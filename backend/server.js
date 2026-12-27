require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const admin = require("firebase-admin");
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");
const zlib = require("zlib");
const { GoogleGenAI } = require("@google/genai");
const {
  ApiError,
  defaultSharedState,
  prepareSharedChanges,
  publicSharedState,
  sameValue,
  withoutLegacyCredentials
} = require("./sharedState");

const app = express();
const PORT = process.env.PORT || 3001;

function parseAllowedOrigins() {
  const raw = (process.env.CORS_ORIGIN || "").trim();
  if (!raw) return [];
  return raw.split(",").map((origin) => origin.trim().replace(/\/+$/, "")).filter(Boolean);
}

const allowedOrigins = parseAllowedOrigins();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (allowedOrigins.length === 0) return callback(null, true);
    return callback(null, false);
  },
}));
app.use(express.json({ limit: "6mb" }));

const AI_MAX_PER_MIN = Math.max(2, Number(process.env.AI_MAX_PER_MIN) || 8);
const AI_MAX_PER_DAY = Math.max(10, Number(process.env.AI_MAX_PER_DAY) || 60);
const aiBuckets = new Map();
const aiDailyBuckets = new Map();
const aiChatCache = new Map();
const aiStudyCache = new Map();
const CHAT_CACHE_TTL_MS = 30 * 60 * 1000;
const STUDY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function getCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCache(cache, key, value, ttlMs, maxSize) {
  if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function hashCacheKey(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

function rateLimitAi(req, res, next) {
  const key = req.user?.uid || req.ip || "anon";
  const now = Date.now();
  const bucket = aiBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiBuckets.set(key, { count: 1, resetAt: now + 60000 });
  } else if (bucket.count >= AI_MAX_PER_MIN) {
    return res.status(429).json({ error: "Trop de requêtes en une minute. Patiente quelques instants avant de relancer." });
  } else {
    bucket.count += 1;
  }

  const dayKey = `${key}:${new Date(now).toISOString().slice(0, 10)}`;
  const daily = aiDailyBuckets.get(dayKey);
  if (!daily) {
    if (aiDailyBuckets.size > 2000) aiDailyBuckets.clear();
    aiDailyBuckets.set(dayKey, 1);
  } else if (daily >= AI_MAX_PER_DAY) {
    return res.status(429).json({ error: "Tu as atteint ta limite quotidienne de requêtes IA. Reviens demain ou consulte les fiches déjà générées." });
  } else {
    aiDailyBuckets.set(dayKey, daily + 1);
  }
  return next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

// ── Initialisation Firebase Admin & Supabase ─────────────────────────────────

let adminInitialized = false;
let db = null;

if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    }
    db = admin.firestore();
    adminInitialized = true;
    console.log("Firebase Admin et Firestore initialisés");
  } catch (error) {
    console.error("Erreur d’initialisation Firebase Admin :", error.message);
  }
} else {
  console.warn("FIREBASE_SERVICE_ACCOUNT_JSON non configuré — routes authentifiées désactivées");
}

const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const supabaseBucket = (process.env.SUPABASE_BUCKET || "library").trim();

const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
}) : null;
const openAIBaseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const openAIModel = process.env.OPENAI_MODEL || "gpt-4o-mini";
const sharedStateRef = db ? db.collection("sharedData").doc("state") : null;

// ── Compression (gzip) + chiffrement au repos (AES-256-GCM) pour Firestore ───

function getDataEncryptionKey() {
  const secret = (process.env.DATA_ENCRYPTION_KEY || "").trim() || (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!secret) return null;
  return crypto.createHash("sha256").update(`student-world-ai:enc:v1:${secret}`).digest();
}

function decodeSharedSnapshot(snapshot) {
  if (!snapshot || !snapshot.exists) return defaultSharedState();
  const raw = snapshot.data() || {};
  if (raw._fmt === "gz+aes256gcm" && typeof raw.data === "string" && typeof raw.iv === "string" && typeof raw.tag === "string") {
    const key = getDataEncryptionKey();
    if (!key) {
      throw new ApiError(500, "Clé de déchiffrement serveur indisponible.");
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(raw.iv, "base64"));
    decipher.setAuthTag(Buffer.from(raw.tag, "base64"));
    const compressed = Buffer.concat([decipher.update(Buffer.from(raw.data, "base64")), decipher.final()]);
    const json = zlib.gunzipSync(compressed).toString("utf8");
    const parsed = JSON.parse(json);
    return { ...defaultSharedState(), ...parsed, revision: Number(raw.revision ?? parsed.revision ?? 0) };
  }
  if (raw._fmt === "gz" && typeof raw.data === "string") {
    const json = zlib.gunzipSync(Buffer.from(raw.data, "base64")).toString("utf8");
    const parsed = JSON.parse(json);
    return { ...defaultSharedState(), ...parsed, revision: Number(raw.revision ?? parsed.revision ?? 0) };
  }
  return { ...defaultSharedState(), ...raw };
}

function encodeSharedState(state, revision) {
  const { revision: _oldRev, updatedAt: _oldAt, _fmt, iv: _iv, tag: _tag, data: _d, ...clean } = state;
  void _oldRev; void _oldAt; void _fmt; void _iv; void _tag; void _d;
  const compact = { ...defaultSharedState(), ...clean, session: null };
  if (Array.isArray(compact.log) && compact.log.length > 200) {
    compact.log = compact.log.slice(0, 200);
  }
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(compact), "utf8"), { level: 6 });
  const key = getDataEncryptionKey();
  if (key) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
    const tag = cipher.getAuthTag();
    const data = encrypted.toString("base64");
    if (data.length > 900000) {
      throw new ApiError(413, "Les données partagées dépassent la limite autorisée.");
    }
    return {
      _fmt: "gz+aes256gcm",
      _v: 1,
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      data,
      revision,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
  }
  const data = compressed.toString("base64");
  if (data.length > 900000) {
    throw new ApiError(413, "Les données partagées dépassent la limite autorisée.");
  }
  return {
    _fmt: "gz",
    _v: 1,
    data,
    revision,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

// ── Gestion des fournisseurs IA ──────────────────────────────────────────────

function isAllowedAiUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Parse un objet fournisseur JSON en normalisant les noms de champs.
 * Accepte: apiKey / api_key / key, baseUrl / base_url / endpoint, model
 */
function parseProvider(raw) {
  if (!raw) return null;
  const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!obj || typeof obj !== "object") return null;

  const apiKey = obj.apiKey || obj.api_key || obj.key || null;
  const baseUrl = obj.baseUrl || obj.base_url || obj.endpoint || null;
  const model = obj.model || "gpt-4o-mini";

  return { apiKey, baseUrl, model };
}

/**
 * Classe gérant une liste de fournisseurs IA avec rotation round-robin
 * et bascule automatique en cas d'erreur.
 */
class AiProviders {
  constructor() {
    this.providers = [];
    this.currentIndex = 0;

    const providersJson = process.env.AI_PROVIDERS_JSON;
    if (providersJson && providersJson.trim() !== "") {
      try {
        const rawArray = JSON.parse(providersJson);
        if (Array.isArray(rawArray)) {
          for (const raw of rawArray) {
            const parsed = parseProvider(raw);
            if (parsed && parsed.apiKey && parsed.baseUrl && isAllowedAiUrl(parsed.baseUrl)) {
              this.providers.push({
                key: parsed.apiKey,
                baseUrl: parsed.baseUrl,
                model: parsed.model || "gpt-4o-mini",
              });
              console.log(`Fournisseur IA ajouté : ${parsed.baseUrl} (modèle: ${parsed.model})`);
            } else {
              console.warn("Fournisseur IA ignoré : clé manquante ou URL invalide/non HTTPS");
            }
          }
        }
      } catch (e) {
        console.error("Erreur lors du parsing de AI_PROVIDERS_JSON :", e.message);
      }
    }

    const googleApiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || "").trim();
    const grokApiKey = process.env.GROK_API_KEY;
    const apiKey = process.env.OPENAI_API_KEY;

    if (googleApiKey) {
      this.providers.push({
        kind: "gemini",
        key: googleApiKey,
        client: new GoogleGenAI({ apiKey: googleApiKey }),
        model: process.env.GOOGLE_MODEL || "gemini-helium"
      });
      console.log("Fournisseur Gemini configuré");
    }

    if (grokApiKey) {
      this.providers.push({
        key: grokApiKey,
        baseUrl: "https://api.x.ai/v1",
        model: process.env.GROK_MODEL || "grok-beta"
      });
      console.log("Fournisseur Grok (xAI) configuré");
    }

    if (apiKey && isAllowedAiUrl(openAIBaseUrl)) {
      this.providers.push({
        key: apiKey,
        baseUrl: openAIBaseUrl,
        model: openAIModel
      });
      console.log("Fournisseur OpenAI configuré");
    }

    if (this.providers.length === 0) {
      console.warn("Aucun fournisseur IA configuré — les requêtes IA échoueront");
    } else {
      console.log(`${this.providers.length} fournisseur(s) IA configuré(s)`);
    }
  }

  getCurrent() {
    if (this.providers.length === 0) return null;
    return this.providers[this.currentIndex];
  }

  next() {
    if (this.providers.length === 0) return;
    this.currentIndex = (this.currentIndex + 1) % this.providers.length;
  }

  retry() {
    if (this.providers.length <= 1) return false;
    this.next();
    return true;
  }
}

const aiProviders = new AiProviders();

// Helper : détecter les erreurs rétryables
function isRetryableError(statusCode) {
  if (statusCode === undefined) return true; // timeout ou erreur réseau
  return [401, 403, 408, 429, 500, 502, 503, 504].includes(statusCode);
}

/* ── Point de terminaison IA ────────────────────────────────────────────── */

app.post("/api/ai/chat", verifyFirebaseToken, requireActiveUser, rateLimitAi, async (req, res) => {
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20 ||
      !messages.every((message) => message && ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string" && message.content.trim().length > 0 && message.content.length <= 16000)) {
    return res.status(400).json({ error: "La conversation est vide ou contient un message invalide ou trop long." });
  }

  const compactMessages = messages.slice(-8).map((msg, idx, arr) => ({
    role: msg.role,
    content: msg.role === "assistant" && idx < arr.length - 1 ? msg.content.trim().slice(0, 1200) : msg.content.trim()
  }));
  const chatCacheKey = compactMessages.length === 1 ? hashCacheKey(compactMessages[0].content.toLowerCase()) : "";
  if (chatCacheKey) {
    const cached = getCache(aiChatCache, chatCacheKey);
    if (cached) {
      return res.json({ modelUsed: cached.modelUsed, reply: cached.reply, cached: true });
    }
  }

  let attempts = 0;
  const maxAttempts = aiProviders.providers.length;
  if (maxAttempts === 0) {
    return res.status(503).json({ error: "Aucun fournisseur IA disponible." });
  }

  while (attempts < maxAttempts) {
    const provider = aiProviders.getCurrent();
    if (!provider || (provider.kind !== "gemini" && !isAllowedAiUrl(provider.baseUrl))) {
      aiProviders.next();
      attempts++;
      continue;
    }

    const model = provider.model;

    try {
      if (provider.kind === "gemini" && provider.client) {
        const input = compactMessages.length === 1
          ? compactMessages[0].content
          : compactMessages.map((msg) => ({
              type: msg.role === "user" ? "user_input" : "model_output",
              content: [{ type: "text", text: msg.content }]
            }));
        let timeoutId;
        const interaction = await Promise.race([
          provider.client.interactions.create({
            model,
            input,
            system_instruction:
              "Tu es l'assistant académique officiel de Student World AI. Quand un bloc [CONTEXTE STUDENT WORLD AI] est fourni, utilise-le directement pour répondre sur la bibliothèque, les offres, les candidatures, le calendrier et les études, sans inventer de document absent. Réponds dans la langue de l'étudiant de façon concise, claire et structurée.",
            store: false
          }),
          new Promise((_, reject) => {
            timeoutId = setTimeout(() => reject(Object.assign(new Error("AI timeout"), { status: 504 })), 25000);
          })
        ]).finally(() => clearTimeout(timeoutId));
        const reply = interaction.output_text;
        if (typeof reply !== "string" || !reply.trim()) {
          aiProviders.next();
          attempts++;
          continue;
        }
        const trimmed = reply.trim();
        if (chatCacheKey) setCache(aiChatCache, chatCacheKey, { modelUsed: model, reply: trimmed }, CHAT_CACHE_TTL_MS, 150);
        return res.json({ modelUsed: model, reply: trimmed });
      }

      const baseUrl = provider.baseUrl;
      const apiKey = provider.key; // jamais loggé
      const base = new URL(baseUrl);
      const response = await fetch(`${base.toString().replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({ model, messages: compactMessages, max_tokens: 700 }),
        signal: AbortSignal.timeout(30000)
      });

      const statusCode = response.status;

      if (response.ok) {
        const result = await response.json();
        const reply = result.choices?.[0]?.message?.content;
        if (typeof reply !== "string" || !reply.trim()) {
          aiProviders.next();
          attempts++;
          continue;
        }
        return res.json({ modelUsed: model, reply: reply.trim() });
      }

      if (isRetryableError(statusCode)) {
        console.error("Fournisseur IA retour statut %d, bascule vers le suivant", statusCode);
        aiProviders.next();
        attempts++;
        continue;
      }

      console.error("Fournisseur IA erreur non rétryable : %d", statusCode);
      return res.status(502).json({ error: "Le fournisseur IA a refusé la requête. Vérifie sa configuration." });
    } catch (fetchError) {
      console.error("Erreur requête fournisseur IA :", fetchError?.message || fetchError);
      const statusCode = fetchError?.status;
      if (statusCode === undefined || isRetryableError(statusCode)) {
        aiProviders.next();
        attempts++;
        continue;
      }
      return res.status(502).json({ error: "Le fournisseur IA a refusé la requête. Vérifie sa configuration." });
    }
  }

  return res.status(502).json({ error: "Tous les fournisseurs IA ont échoué. Réessaie plus tard." });
});

const ALLOWED_STUDY_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

app.post("/api/ai/study-pack", verifyFirebaseToken, requireActiveUser, rateLimitAi, async (req, res) => {
  const mode = req.body?.mode === "schedule" ? "schedule" : req.body?.mode === "course" ? "course" : null;
  const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 180) : "";
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 140) : "";
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  const instructions = typeof req.body?.instructions === "string" ? req.body.instructions.trim().slice(0, 1500) : "";
  const focus = req.body?.focus === "summary" || req.body?.focus === "quiz" ? req.body.focus : "full";
  const lang = req.body?.language === "en" ? "en" : "fr";
  const rawImages = Array.isArray(req.body?.images) ? req.body.images : [];
  const validImages = [];
  for (const img of rawImages.slice(0, 4)) {
    const b64 = typeof img?.base64 === "string" ? img.base64.trim() : "";
    const mime = typeof img?.mimeType === "string" ? img.mimeType.trim().toLowerCase() : "";
    if (b64 && ALLOWED_STUDY_IMAGE_MIMES.has(mime) && b64.length <= 5_500_000) {
      validImages.push({ base64: b64, mimeType: mime });
    }
  }
  const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
  const imageMimeType = typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.trim().toLowerCase() : "";
  if (!validImages.length && imageBase64 && ALLOWED_STUDY_IMAGE_MIMES.has(imageMimeType) && imageBase64.length <= 5_500_000) {
    validImages.push({ base64: imageBase64, mimeType: imageMimeType });
  }
  const hasImage = validImages.length > 0;

  if (!mode || (!hasImage && (!content || content.length < 10 || content.length > 24000))) {
    return res.status(400).json({ error: "Fournis un contenu ou une photo de cours/programme valide." });
  }
  if ((imageBase64 || rawImages.length > 0) && !hasImage) {
    return res.status(400).json({ error: "Image invalide ou trop lourde (JPG, PNG ou WebP, 4 Mo max)." });
  }
  if (aiProviders.providers.length === 0) {
    return res.status(503).json({ error: "Aucun fournisseur IA disponible." });
  }

  const focusHint = focus === "summary"
    ? "Priorité : produis un résumé très clair et complet, 5 keyTakeaways, 1 tableau récapitulatif et un schéma simple (3 flashcards, 3 QCM courts)."
    : focus === "quiz"
      ? "Priorité : produis un résumé concis, 6 flashcards ciblées et 6 à 8 questions QCM à 4 options avec explications."
      : "Produis 5 keyTakeaways, 1-2 tableaux, 5-7 nœuds graph reliés, 3-4 étapes de simulateur, 5 flashcards et 5 questions QCM à 4 options.";

  const prompt = mode === "course"
    ? [
        `Réponds STRICTEMENT en JSON valide sans texte ni bloc markdown autour. Langue : ${lang === "en" ? "English" : "français"}.`,
        `Matière : ${subject || "Générale"}. Titre : ${title || "Cours"}.`,
        hasImage
          ? `${validImages.length} photo(s) de notes de cours, tableau, schéma ou polycopié sont jointes : lis attentivement tout le texte, les formules, tableaux et schémas visibles.`
          : "",
        instructions ? `Consignes personnelles de l'étudiant (À RESPECTER PRIORITAIREMENT) : ${instructions}` : "",
        `Schéma attendu : {"summary":"string","keyTakeaways":["string"],"tables":[{"title":"string","headers":["string"],"rows":[["string"]]}],"graph":{"title":"string","nodes":[{"id":"c1","label":"string","summary":"string","formula":"string","group":"string"}],"edges":[{"from":"c1","to":"c2","relation":"string"}]},"interactiveLab":{"title":"string","subtitle":"string","stages":[{"title":"string","description":"string","equationOrRule":"string"}],"parameter":{"name":"string","unit":"string","min":0,"max":100,"step":5,"defaultValue":50,"effect":"string"}},"flashcards":[{"id":"f1","front":"string","back":"string"}],"quiz":[{"id":"q1","question":"string","options":["A","B","C","D"],"correctIndex":0,"explanation":"string"}]}.`,
        focusHint,
        content ? `Notes / Cours :\n${content.slice(0, 15000)}` : ""
      ].filter(Boolean).join("\n")
    : [
        `Réponds STRICTEMENT en JSON valide sans texte ni bloc markdown autour. Langue : ${lang === "en" ? "English" : "français"}.`,
        `Semaine / Titre : ${title || "Programme de la semaine"}.`,
        hasImage
          ? `${validImages.length} photo(s) d'emploi du temps ou de programme de semaine sont jointes : extrais chaque créneau, matière, jour/heure, devoir, contrôle ou examen visible.`
          : "",
        `Schéma attendu : {"items":[{"subject":"string","topic":"string","dayOrDate":"string","kind":"Cours|Contrôle|Examen|TD / TP|Révision","notes":"string"}],"advice":"string"}.`,
        content ? `Programme / précisions :\n${content.slice(0, 12000)}` : ""
      ].filter(Boolean).join("\n");

  const imgSig = validImages.map((im) => `${im.base64.slice(0, 400)}:${im.base64.length}`).join(",");
  const studyCacheKey = hashCacheKey(`${mode}|${focus}|${lang}|${title}|${subject}|${instructions}|${content.slice(0, 12000)}|${imgSig}`);
  const cachedStudy = getCache(aiStudyCache, studyCacheKey);
  if (cachedStudy) {
    return res.json({ modelUsed: cachedStudy.modelUsed, result: cachedStudy.result, cached: true });
  }

  let attempts = 0;
  while (attempts < aiProviders.providers.length) {
    const provider = aiProviders.getCurrent();
    if (!provider || (provider.kind !== "gemini" && !isAllowedAiUrl(provider.baseUrl))) {
      aiProviders.next();
      attempts++;
      continue;
    }
    const model = provider.model;
    try {
      let rawText = "";
      if (provider.kind === "gemini" && provider.client) {
        const input = hasImage
          ? [
              { type: "text", text: prompt },
              ...validImages.map((im) => ({ type: "image", data: im.base64, mime_type: im.mimeType }))
            ]
          : prompt;
        const interaction = await provider.client.interactions.create({
          model,
          input,
          system_instruction: "Tu es l'assistant académique officiel de Student World AI. Réponds uniquement avec du JSON valide.",
          store: false,
          response_format: { type: "text", mime_type: "application/json" }
        });
        rawText = interaction.output_text || "";
      } else {
        const base = new URL(provider.baseUrl);
        const userContent = hasImage
          ? [
              { type: "text", text: prompt },
              ...validImages.map((im) => ({ type: "image_url", image_url: { url: `data:${im.mimeType};base64,${im.base64}` } }))
            ]
          : prompt;
        const response = await fetch(`${base.toString().replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.key}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: userContent }] }),
          signal: AbortSignal.timeout(70000)
        });
        if (!response.ok) {
          if (isRetryableError(response.status)) { aiProviders.next(); attempts++; continue; }
          return res.status(502).json({ error: "Le fournisseur IA n'a pas pu générer le module d'étude." });
        }
        const json = await response.json();
        rawText = json.choices?.[0]?.message?.content || "";
      }
      const cleaned = rawText.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "");
      const parsed = JSON.parse(cleaned);
      setCache(aiStudyCache, studyCacheKey, { modelUsed: model, result: parsed }, STUDY_CACHE_TTL_MS, 80);
      return res.json({ modelUsed: model, result: parsed });
    } catch (err) {
      console.error("study-pack error:", err?.message || err);
      aiProviders.next();
      attempts++;
    }
  }
  return res.status(502).json({ error: "L'analyse n'a pas pu aboutir pour le moment. Réessaie dans quelques instants." });
});

function requireDatabase(res) {
  if (!db || !adminInitialized) {
    res.status(503).json({ error: "Firebase Admin ou Firestore n’est pas configuré sur le backend." });
    return false;
  }
  return true;
}

async function requireActiveUser(req, res, next) {
  if (!requireDatabase(res)) return;
  try {
    const userSnapshot = await db.collection("users").doc(req.user.uid).get();
    if (!userSnapshot.exists || userSnapshot.data().status !== "Actif") {
      return res.status(403).json({ error: "Ce compte est suspendu ou n’est plus actif." });
    }
    req.userRecord = userSnapshot.data();
    return next();
  } catch (error) {
    console.error("Failed to validate account status:", error);
    return res.status(500).json({ error: "Impossible de vérifier le statut du compte." });
  }
}

function requestIdentity(req) {
  return {
    uid: req.user.uid,
    email: req.user.email || "",
    role: req.user.role || req.userRecord?.role || ""
  };
}

async function verifyFirebaseToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid authorization token" });
  }

  const idToken = authHeader.split("Bearer ")[1];
  if (!adminInitialized) {
    return res.status(500).json({ error: "Firebase Admin not configured on backend" });
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error("Token verification failed:", error);
    return res.status(403).json({ error: "Unauthorized or expired token" });
  }
}

app.get("/health", (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.post("/api/auth/provision", verifyFirebaseToken, async (req, res) => {
  if (!requireDatabase(res)) return;
  const requestedRole = req.body?.role;
  const identity = requestIdentity(req);
  const email = String(identity.email || "").trim().toLowerCase();
  const profileInput = req.body?.profile;
  if (requestedRole !== "student" && requestedRole !== "organization") {
    return res.status(400).json({ error: "Type de compte invalide." });
  }
  if (!email) return res.status(400).json({ error: "Le compte Firebase ne possède pas d’adresse e-mail." });
  if (!profileInput || typeof profileInput !== "object" || Array.isArray(profileInput)) {
    return res.status(400).json({ error: "Profil invalide." });
  }
  const profile = {};
  for (const field of ["name", "university", "field", "specialty", "organization", "orgType", "country", "website", "contact", "description"]) {
    const value = profileInput[field];
    if (value !== undefined) {
      if (typeof value !== "string" || value.length > 600) return res.status(400).json({ error: `Champ de profil invalide : ${field}.` });
      profile[field] = value.trim();
    }
  }

  const uid = req.user.uid;
  const userRef = db.collection("users").doc(uid);
  let assignedRole;
  let previousAccountId = "";
  try {
    const existingUser = await userRef.get();
    if (existingUser.exists && existingUser.data().status !== "Actif") return res.status(403).json({ error: "Ce compte est suspendu." });

    await db.runTransaction(async (transaction) => {
      const [userSnapshot, sharedSnapshot] = await Promise.all([
        transaction.get(userRef),
        transaction.get(sharedStateRef)
      ]);
      const shared = decodeSharedSnapshot(sharedSnapshot);
      const existingAccount = shared.accounts.find((account) => account.id === uid || String(account.email).toLowerCase() === email);
      const configuredSuperAdminEmail = String(process.env.SUPERADMIN_EMAIL || "").trim().toLowerCase();
      const canBootstrapSuperAdmin = async (role) => {
        if (!configuredSuperAdminEmail || email !== configuredSuperAdminEmail || role === "superadmin") return false;
        const superAdmins = await transaction.get(db.collection("users").where("role", "==", "superadmin").limit(1));
        return superAdmins.empty;
      };

      if (userSnapshot.exists) {
        assignedRole = userSnapshot.data().role;
        if (!["student", "organization", "admin", "superadmin"].includes(assignedRole)) {
          throw new ApiError(403, "Le rôle de ce compte n’est pas valide.");
        }
        if (await canBootstrapSuperAdmin(assignedRole)) assignedRole = "superadmin";
        transaction.set(userRef, {
          ...profile, email, role: assignedRole,
          emailVerified: Boolean(req.user.email_verified),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      } else {
        if (!shared.settings.registrationOpen) throw new ApiError(403, "Les inscriptions sont momentanément fermées.");
        assignedRole = (existingAccount?.role === "student" || existingAccount?.role === "organization")
          ? existingAccount.role : requestedRole;
        if (await canBootstrapSuperAdmin(assignedRole)) assignedRole = "superadmin";
        transaction.create(userRef, {
          uid, email, ...profile, role: assignedRole, status: "Actif",
          emailVerified: Boolean(req.user.email_verified),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }

      const oldAccount = existingAccount || {};
      const oldId = oldAccount.id;
      previousAccountId = oldId && oldId !== uid ? oldId : "";
      const accountName = profile.name || oldAccount.name || email.split("@")[0];
      const account = {
        ...withoutLegacyCredentials(oldAccount),
        id: uid, email, name: accountName, role: assignedRole,
        status: oldAccount.status || "Actif",
        emailVerified: Boolean(req.user.email_verified),
        createdAt: oldAccount.createdAt || new Date().toISOString()
      };
      if (assignedRole === "student") {
        account.student = { university: profile.university || "", field: profile.field || "", specialty: profile.specialty || "" };
      } else if (assignedRole === "organization") {
        account.org = {
          type: profile.orgType || "", country: profile.country || "", website: profile.website || "",
          contact: profile.contact || "", description: profile.description || "",
          verification: oldAccount.org?.verification || (shared.settings.requireOrgVerification ? "En attente" : "Vérifiée")
        };
      }
      const replaceId = (id) => id === oldId || id === email ? uid : id;
      const accounts = shared.accounts.filter((item) => item.email !== email && item.id !== uid).map(withoutLegacyCredentials);
      accounts.push(account);
      const threads = (shared.threads || []).map((thread) => {
        const reads = { ...(thread.reads || {}) };
        if (oldId && oldId !== uid && reads[oldId] !== undefined) {
          reads[uid] = reads[oldId];
          delete reads[oldId];
        }
        return {
          ...thread,
          memberIds: (thread.memberIds || []).map(replaceId),
          createdBy: replaceId(thread.createdBy),
          messages: (thread.messages || []).map((message) => ({ ...message, authorId: replaceId(message.authorId) })),
          reads
        };
      });
      transaction.set(sharedStateRef, encodeSharedState({
        ...shared,
        accounts,
        library: (shared.library || []).map((item) => ({ ...item, depositorId: replaceId(item.depositorId) })),
        offers: (shared.offers || []).map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        received: (shared.received || []).map((item) => ({ ...item, ownerId: replaceId(item.ownerId), applicantId: replaceId(item.applicantId) })),
        projects: (shared.projects || []).map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        posts: (shared.posts || []).map((item) => ({
          ...item, authorId: replaceId(item.authorId),
          helpers: (item.helpers || []).map((helper) => ({ ...helper, id: replaceId(helper.id) }))
        })),
        proposals: (shared.proposals || []).map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        verified: (shared.verified || []).map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        threads, session: null
      }, Number(shared.revision || 0) + 1));
    });

    const userRecord = await admin.auth().getUser(uid);
    await admin.auth().setCustomUserClaims(uid, { ...(userRecord.customClaims || {}), role: assignedRole });
    return res.json({ role: assignedRole, previousAccountId });
  } catch (error) {
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
    console.error("Account provisioning failed:", error);
    return res.status(500).json({ error: "Le profil du compte n’a pas pu être créé." });
  }
});

app.get("/api/data/shared", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  try {
    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(sharedStateRef);
      const rawStored = snapshot.exists ? snapshot.data() : {};
      const stored = decodeSharedSnapshot(snapshot);
      const { revision: storedRevision, ...state } = stored;
      const accounts = (state.accounts || []).map(withoutLegacyCredentials);
      const canonical = { ...defaultSharedState(), ...state, accounts, session: null };
      const revision = Number(storedRevision || 0);
      const needsEncryptionUpgrade = snapshot.exists && !rawStored._fmt;
      if (snapshot.exists && (needsEncryptionUpgrade || !sameValue(state.accounts || [], accounts))) {
        transaction.set(sharedStateRef, encodeSharedState(canonical, revision + 1));
        return { data: publicSharedState(canonical, requestIdentity(req)), revision: revision + 1 };
      }
      return { data: publicSharedState(canonical, requestIdentity(req)), revision };
    });
    return res.json(result);
  } catch (error) {
    console.error("Shared data load failed:", error);
    return res.status(500).json({ error: "Les données partagées n’ont pas pu être chargées." });
  }
});

app.post("/api/data/shared", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  const incoming = req.body?.data;
  const revision = Number(req.body?.revision);
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming) || !Number.isInteger(revision) || revision < 0) {
    return res.status(400).json({ error: "Les données ou leur révision sont invalides." });
  }
  try {
    const changes = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(sharedStateRef);
      const previous = decodeSharedSnapshot(snapshot);
      const currentRevision = Number(previous.revision || 0);
      if (revision !== currentRevision) throw new ApiError(409, "Les données ont changé depuis leur chargement. Recharge la page avant de réessayer.");
      const identity = requestIdentity(req);
      const prepared = prepareSharedChanges(previous, incoming, identity);

      const nextAccounts = new Map(prepared.accounts.map((account) => [account.id, account]));
      const accountChanges = previous.accounts.filter((account) => {
        const next = nextAccounts.get(account.id);
        return !next || next.status !== account.status;
      });
      const userSnapshots = await Promise.all(accountChanges.map((account) => transaction.get(db.collection("users").doc(account.id))));
      accountChanges.forEach((account, index) => {
        const ref = db.collection("users").doc(account.id);
        const next = nextAccounts.get(account.id);
        if (!next) {
          if (userSnapshots[index].exists) transaction.delete(ref);
        } else {
          if (!userSnapshots[index].exists) throw new ApiError(412, `Le compte Firebase ${account.email} n’a pas été trouvé.`);
          transaction.set(ref, { status: next.status, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        }
      });
      const nextRevision = currentRevision + 1;
      transaction.set(sharedStateRef, encodeSharedState({ ...prepared, session: null }, nextRevision));
      return {
        revision: nextRevision,
        removed: accountChanges.filter((account) => !nextAccounts.has(account.id)).map((account) => account.id),
        statusChanges: accountChanges.filter((account) => nextAccounts.has(account.id))
          .map((account) => ({ uid: account.id, status: nextAccounts.get(account.id).status }))
      };
    });

    await Promise.all(changes.statusChanges.map(async ({ uid, status }) => {
      await admin.auth().updateUser(uid, { disabled: status !== "Actif" });
      if (status !== "Actif") await admin.auth().revokeRefreshTokens(uid);
    }));
    await Promise.all(changes.removed.map(async (uid) => {
      try { await admin.auth().deleteUser(uid); }
      catch (error) { if (error.code !== "auth/user-not-found") throw error; }
    }));
    return res.json({ revision: changes.revision });
  } catch (error) {
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
    console.error("Shared data save failed:", error);
    return res.status(500).json({ error: "Les données partagées n’ont pas pu être enregistrées." });
  }
});

app.all("/api/data", (req, res) => {
  res.status(410).json({ error: "This endpoint has been retired. Use the authenticated Firebase application." });
});


app.post("/api/documents/upload", verifyFirebaseToken, requireActiveUser, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    if (!db || !supabase) {
      return res.status(503).json({ error: "Firestore or Supabase storage not initialized" });
    }

    const uid = req.user.uid;
    const visibility = req.body.visibility === "public" ? "public" : "private";
    const title = String(req.body.title || req.file.originalname).trim().slice(0, 255);
    const docId = typeof req.body.docId === "string" && req.body.docId.trim()
      ? req.body.docId.trim()
      : crypto.randomUUID();
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(docId)) {
      return res.status(400).json({ error: "Identifiant de document invalide." });
    }

    const fileBuffer = req.file.buffer;
    const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    if (visibility === "public") {
      const existingPublic = await db.collection("documents")
        .where("blobHash", "==", sha256)
        .where("visibility", "==", "public")
        .limit(1)
        .get();

      if (!existingPublic.empty) {
        return res.status(409).json({
          status: "rejected_duplicate",
          message: "Ce document existe déjà dans la bibliothèque publique."
        });
      }
    }

    const blobRef = db.collection("file_blobs").doc(sha256);
    let isNewBlob = false;

    await db.runTransaction(async (transaction) => {
      const blobSnap = await transaction.get(blobRef);
      if (!blobSnap.exists) {
        isNewBlob = true;
        transaction.set(blobRef, { refCount: 1, createdAt: admin.firestore.FieldValue.serverTimestamp() });
      } else {
        const currentCount = blobSnap.data().refCount || 0;
        transaction.update(blobRef, { refCount: currentCount + 1 });
      }
    });

    const storagePath = `blobs/${sha256}`;

    if (isNewBlob) {
      const { error: uploadError } = await supabase.storage
        .from(supabaseBucket)
        .upload(storagePath, fileBuffer, {
          contentType: req.file.mimetype,
          upsert: true
        });

      if (uploadError) {
        console.error("Supabase upload error:", uploadError);
        await db.runTransaction(async (transaction) => {
          const blobSnap = await transaction.get(blobRef);
          if (!blobSnap.exists) return;
          const nextCount = (blobSnap.data().refCount || 1) - 1;
          if (nextCount <= 0) transaction.delete(blobRef);
          else transaction.update(blobRef, { refCount: nextCount });
        }).catch((rollbackError) => console.error("Blob refCount rollback failed:", rollbackError));
        return res.status(500).json({ error: "Failed to upload file to storage" });
      }
    }

    const docRef = db.collection("documents").doc(docId);
    await docRef.set({
      id: docId,
      title,
      visibility,
      blobHash: sha256,
      storagePath,
      ownerId: uid,
      status: "processed",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    let pointsAwarded = 0;
    if (visibility === "public") {
      const logRef = db.collection("point_logs").doc(`${uid}_${docId}`);
      await db.runTransaction(async (transaction) => {
        const logSnap = await transaction.get(logRef);
        if (!logSnap.exists) {
          pointsAwarded = 10;
          transaction.set(logRef, { uid, docId, points: 10, awardedAt: admin.firestore.FieldValue.serverTimestamp() });
          const userRef = db.collection("users").doc(uid);
          const userSnap = await transaction.get(userRef);
          const currentPoints = userSnap.exists ? (userSnap.data().points || 0) : 0;
          transaction.set(userRef, { points: currentPoints + 10 }, { merge: true });
        }
      });
    }

    return res.status(201).json({
      success: true,
      docId,
      blobHash: sha256,
      visibility,
      pointsAwarded
    });
  } catch (err) {
    console.error("Document upload error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

app.delete("/api/documents/:docId", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  try {
    const { docId } = req.params;
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(docId)) {
      return res.status(400).json({ error: "Invalid document ID" });
    }
    const uid = req.user.uid;

    if (!db || !supabase) {
      return res.status(503).json({ error: "Firestore or Supabase storage not initialized" });
    }

    const docRef = db.collection("documents").doc(docId);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return res.status(404).json({ error: "Document not found" });
    }

    const docData = docSnap.data();
    if (docData.ownerId !== uid) {
      return res.status(403).json({ error: "Forbidden: You are not the owner of this document" });
    }

    const blobHash = docData.blobHash;
    await docRef.delete();

    let shouldDeletePhysical = false;
    if (blobHash) {
      const blobRef = db.collection("file_blobs").doc(blobHash);
      await db.runTransaction(async (transaction) => {
        const blobSnap = await transaction.get(blobRef);
        if (!blobSnap.exists) return;
        const currentCount = blobSnap.data().refCount || 1;
        const newCount = currentCount - 1;
        if (newCount <= 0) {
          shouldDeletePhysical = true;
          transaction.delete(blobRef);
        } else {
          transaction.update(blobRef, { refCount: newCount });
        }
      });

      if (shouldDeletePhysical) {
        await supabase.storage.from(supabaseBucket).remove([`blobs/${blobHash}`]).catch((err) => {
          console.error("Failed to delete physical file from Supabase:", err);
        });
      }
    }

    return res.json({ success: true, message: "Document deleted successfully" });
  } catch (err) {
    console.error("Document deletion error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});


app.post("/api/admin/accounts", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (req.user.role !== "superadmin") return res.status(403).json({ error: "Seul le super administrateur peut créer des comptes administrateurs." });
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ error: "Le nom ou l’adresse e-mail est invalide." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Le mot de passe temporaire doit contenir au moins 8 caractères." });
  }
  let user;
  try {
    user = await admin.auth().createUser({ email, password, displayName: name, emailVerified: true });
    await admin.auth().setCustomUserClaims(user.uid, { role: "admin" });
    await db.runTransaction(async (transaction) => {
      const userRef = db.collection("users").doc(user.uid);
      const [userSnapshot, sharedSnapshot] = await Promise.all([
        transaction.get(userRef),
        transaction.get(sharedStateRef)
      ]);
      if (userSnapshot.exists) throw new ApiError(409, "Un compte existe déjà avec cette adresse.");
      const shared = decodeSharedSnapshot(sharedSnapshot);
      if (shared.accounts.some((account) => String(account.email).toLowerCase() === email)) {
        throw new ApiError(409, "Un compte existe déjà avec cette adresse.");
      }
      const now = new Date().toISOString();
      transaction.create(userRef, {
        uid: user.uid, email, name, role: "admin", status: "Actif", emailVerified: true,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      transaction.set(sharedStateRef, encodeSharedState({
        ...shared,
        accounts: [...shared.accounts, { id: user.uid, email, name, role: "admin", status: "Actif", emailVerified: true, createdAt: now }],
        session: null
      }, Number(shared.revision || 0) + 1));
    });
    return res.json({ ok: true });
  } catch (error) {
    if (user) {
      await admin.auth().deleteUser(user.uid).catch((cleanupError) => console.error("Admin account rollback failed:", cleanupError));
    }
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
    if (error.code === "auth/email-already-exists") return res.status(409).json({ error: "Un compte Firebase existe déjà avec cette adresse." });
    console.error("Admin account creation failed:", error);
    return res.status(500).json({ error: "Le compte administrateur n’a pas pu être créé." });
  }
});

app.post("/api/admin/accounts/:uid", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (req.user.role !== "superadmin") return res.status(403).json({ error: "Seul le super administrateur peut gérer les administrateurs." });
  const { uid } = req.params;
  const action = req.body?.action;
  if (!uid || uid === req.user.uid || !["suspend", "restore", "remove"].includes(action)) {
    return res.status(400).json({ error: "L’action ou le compte ciblé est invalide." });
  }
  const userRef = db.collection("users").doc(uid);
  try {
    const userSnapshot = await userRef.get();
    if (!userSnapshot.exists || userSnapshot.data().role !== "admin") {
      return res.status(404).json({ error: "Ce compte administrateur n’existe plus." });
    }
    if (action === "remove") {
      await admin.auth().deleteUser(uid);
      await db.runTransaction(async (transaction) => {
        const stateSnapshot = await transaction.get(sharedStateRef);
        const state = decodeSharedSnapshot(stateSnapshot);
        transaction.delete(userRef);
        transaction.set(sharedStateRef, encodeSharedState({
          ...state,
          accounts: state.accounts.filter((account) => account.id !== uid),
          session: null
        }, Number(state.revision || 0) + 1));
      });
      return res.json({ ok: true });
    }
    const status = action === "suspend" ? "Suspendu" : "Actif";
    await admin.auth().updateUser(uid, { disabled: action === "suspend" });
    if (action === "suspend") await admin.auth().revokeRefreshTokens(uid);
    await db.runTransaction(async (transaction) => {
      const stateSnapshot = await transaction.get(sharedStateRef);
      const state = decodeSharedSnapshot(stateSnapshot);
      transaction.set(userRef, { status, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      transaction.set(sharedStateRef, encodeSharedState({
        ...state,
        accounts: state.accounts.map((account) => account.id === uid ? { ...account, status } : account),
        session: null
      }, Number(state.revision || 0) + 1));
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Admin account update failed:", error);
    return res.status(500).json({ error: "La gestion du compte administrateur a échoué." });
  }
});

app.post("/api/library/upload-url", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (!supabase) return res.status(503).json({ error: "Supabase Storage n’est pas configuré sur le backend." });
  const { documentId, fileName, contentType, fileSize } = req.body || {};
  if (typeof documentId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(documentId) ||
      typeof fileName !== "string" || fileName.length > 255 ||
      typeof contentType !== "string" || contentType.length > 150 ||
      !Number.isInteger(fileSize) || fileSize < 1 || fileSize > 30 * 1024 * 1024) {
    return res.status(400).json({ error: "Les informations du fichier sont invalides (30 Mo maximum)." });
  }
  try {
    const path = `library/${req.user.uid}/${documentId}`;
    const { data, error } = await supabase.storage.from(supabaseBucket).createSignedUploadUrl(path, { upsert: false });
    if (error) throw error;
    return res.json({ path, token: data.token });
  } catch (error) {
    console.error("Supabase upload URL creation failed:", error);
    return res.status(500).json({ error: "L’autorisation de dépôt n’a pas pu être créée." });
  }
});

app.get("/api/library/:documentId/download-url", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (!supabase) return res.status(503).json({ error: "Supabase Storage n’est pas configuré sur le backend." });
  try {
    const snapshot = await sharedStateRef.get();
    const item = (decodeSharedSnapshot(snapshot).library || []).find((entry) => entry.id === req.params.documentId);
    if (!item) return res.status(404).json({ error: "Document introuvable dans la bibliothèque." });
    const path = `library/${item.depositorId}/${item.id}`;
    const { data, error } = await supabase.storage.from(supabaseBucket).createSignedUrl(path, 60);
    if (error) throw error;
    return res.json({ url: data.signedUrl });
  } catch (error) {
    console.error("Supabase download URL creation failed:", error);
    return res.status(500).json({ error: "Le lien de téléchargement n’a pas pu être créé." });
  }
});

app.post("/api/library/:documentId/delete", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (!supabase) return res.status(503).json({ error: "Supabase Storage n’est pas configuré sur le backend." });
  try {
    const snapshot = await sharedStateRef.get();
    const item = (decodeSharedSnapshot(snapshot).library || []).find((entry) => entry.id === req.params.documentId);
    if (!item) return res.status(404).json({ error: "Document introuvable dans la bibliothèque." });
    if (item.depositorId !== req.user.uid && !["admin", "superadmin"].includes(req.user.role)) {
      return res.status(403).json({ error: "Tu ne peux pas supprimer ce document." });
    }
    const { error } = await supabase.storage.from(supabaseBucket).remove([`library/${item.depositorId}/${item.id}`]);
    if (error) throw error;
    return res.json({ ok: true });
  } catch (error) {
    console.error("Supabase file deletion failed:", error);
    return res.status(500).json({ error: "Le fichier n’a pas pu être supprimé." });
  }
});

app.post("/api/chat/attachments/upload", verifyFirebaseToken, requireActiveUser, upload.single("file"), async (req, res) => {
  if (!supabase) return res.status(503).json({ error: "Supabase Storage n’est pas configuré sur le backend." });
  const { threadId, messageId } = req.body || {};
  if (typeof threadId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(threadId) ||
      typeof messageId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(messageId) ||
      !req.file || req.file.size < 1 || req.file.size > 20 * 1024 * 1024) {
    return res.status(400).json({ error: "Les informations du fichier sont invalides (20 Mo maximum)." });
  }
  try {
    const snapshot = await sharedStateRef.get();
    const thread = (decodeSharedSnapshot(snapshot).threads || []).find((item) => item.id === threadId);
    if (!thread || !(thread.memberIds || []).includes(req.user.uid)) {
      return res.status(404).json({ error: "Conversation introuvable." });
    }
    const path = `chat/${threadId}/${req.user.uid}/${messageId}`;
    const contentType = req.file.mimetype || "application/octet-stream";
    const fileName = req.file.originalname.slice(0, 255);
    const { error } = await supabase.storage.from(supabaseBucket).upload(path, req.file.buffer, { contentType, upsert: false });
    if (error) throw error;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    try {
      const viewOnce = req.body?.viewOnce === "true";
      await db.collection("chat_attachments").doc(`${threadId}__${messageId}`).create({
        threadId, messageId, ownerId: req.user.uid, path, fileName, contentType, fileSize: req.file.size,
        viewOnce,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresAt)
      });
    } catch (error) {
      const removal = await supabase.storage.from(supabaseBucket).remove([path]);
      if (removal.error) console.error("Unreferenced chat attachment removal failed:", removal.error);
      throw error;
    }
    return res.json({ expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error("Chat attachment upload URL creation failed:", error);
    return res.status(500).json({ error: "L’autorisation d’envoi du fichier n’a pas pu être créée." });
  }
});

app.get("/api/chat/attachments/:threadId/:messageId/download-url", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  if (!supabase) return res.status(503).json({ error: "Supabase Storage n’est pas configuré sur le backend." });
  const { threadId, messageId } = req.params;
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(threadId) || !/^[A-Za-z0-9_-]{1,100}$/.test(messageId)) {
    return res.status(400).json({ error: "L’identifiant du fichier est invalide." });
  }
  try {
    const snapshot = await sharedStateRef.get();
    const thread = (decodeSharedSnapshot(snapshot).threads || []).find((item) => item.id === threadId);
    if (!thread || !(thread.memberIds || []).includes(req.user.uid)) {
      return res.status(404).json({ error: "Conversation introuvable." });
    }
    const message = (thread.messages || []).find((item) => item.id === messageId && item.attachment?.id === messageId);
    const attachmentRef = db.collection("chat_attachments").doc(`${threadId}__${messageId}`);
    const attachmentSnapshot = await attachmentRef.get();
    if (!message || !attachmentSnapshot.exists) return res.status(404).json({ error: "Ce fichier n’est plus disponible." });
    const attachment = attachmentSnapshot.data();
    if (attachment.threadId !== threadId || attachment.ownerId !== message.authorId) {
      return res.status(404).json({ error: "Ce fichier n’est plus disponible." });
    }
    if (attachment.expiresAt.toDate() <= new Date()) {
      const { error } = await supabase.storage.from(supabaseBucket).remove([attachment.path]);
      if (error) throw error;
      await attachmentRef.delete();
      return res.status(410).json({ error: "Ce fichier a expiré après 24 heures." });
    }
    const { data, error } = await supabase.storage.from(supabaseBucket).createSignedUrl(attachment.path, 60);
    if (error) throw error;
    if (attachment.viewOnce && attachment.ownerId !== req.user.uid) {
      await attachmentRef.update({ expiresAt: admin.firestore.Timestamp.fromDate(new Date(0)) }).catch((err) => {
        console.error("Failed to expire view-once attachment:", err);
      });
    }
    return res.json({ url: data.signedUrl });
  } catch (error) {
    console.error("Chat attachment download URL creation failed:", error);
    return res.status(500).json({ error: "Le lien de consultation du fichier n’a pas pu être créé." });
  }
});

async function cleanupExpiredChatAttachments() {
  if (!db || !supabase) return;
  try {
    const expired = await db.collection("chat_attachments")
      .where("expiresAt", "<=", admin.firestore.Timestamp.now())
      .limit(100)
      .get();
    for (const attachment of expired.docs) {
      const { error } = await supabase.storage.from(supabaseBucket).remove([attachment.data().path]);
      if (error) {
        console.error("Expired chat attachment removal failed:", error);
        continue;
      }
      await attachment.ref.delete();
    }
  } catch (error) {
    console.error("Expired chat attachment cleanup failed:", error);
  }
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Student World AI backend running on port ${PORT}`);
  const cleanupTimer = setInterval(() => { void cleanupExpiredChatAttachments(); }, 60 * 60 * 1000);
  cleanupTimer.unref();
});
