require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const admin = require("firebase-admin");
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");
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

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

// ── Gestion des fournisseurs IA ──────────────────────────────────────────────

/**
 * Parse un objet fournisseur JSON en normalisant les noms de champs.
 * Accepte: apiKey / api_key / key, baseUrl / base_url / endpoint, model
 * Retourne { key, baseUrl, model } avec key masqué pour le logging.
 */
function parseProvider(raw) {
  if (!raw) return null;
  const obj = typeof raw === "string" ? JSON.parse(raw) : raw;

  // Normaliser la clé API (apiKey / api_key / key)
  let apiKey = obj.apiKey || obj.api_key || obj.key || null;

  // Normaliser l'URL de base (baseUrl / base_url / endpoint)
  let baseUrl = obj.baseUrl || obj.base_url || obj.endpoint || null;

  // Normaliser le modèle
  const model = obj.model || "gpt-4o-mini";

  // Sécurité : ne jamais retourner la clé en clair; on la masque pour le logging
  // La clé est stockée séparément dans la structure Provider

  return { apiKey, baseUrl, model };
}

/**
 * Classe gérant une liste de fournisseurs IA avec rotation round-robin
 * et bascule automatique en cas d'erreur.
 */
class AiProviders {
  constructor() {
    // Essayer de parser AI_PROVIDERS_JSON en premier
    let providersJson = process.env.AI_PROVIDERS_JSON;

    // Fallback vers OPENAI_BASE_URL + OPENAI_API_KEY si vide
    if (!providersJson || providersJson.trim() === "") {
      const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
      const apiKey = process.env.OPENAI_API_KEY;
      const googleApiKey = process.env.GOOGLE_AI_KEY;

      if (googleApiKey) {
        this.providers.push({
          key: googleApiKey,
          baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
          model: process.env.GOOGLE_MODEL || "gemini-1.5-flash"
        });
        console.log("Fournisseur Google Gemini configuré via GOOGLE_AI_KEY");
      }

      if (apiKey) {
        this.providers.push({
          key: apiKey,
          baseUrl: baseUrl,
          model: process.env.OPENAI_MODEL || "gpt-4o-mini"
        });
        console.log("Fournisseur OpenAI configuré via OPENAI_API_KEY");
      }
    }

    this.providers = [];
    this.currentIndex = 0;

    if (providersJson) {
      try {
        const rawArray = JSON.parse(providersJson);
        if (Array.isArray(rawArray)) {
          for (const raw of rawArray) {
            const parsed = parseProvider(raw);
            if (parsed && parsed.apiKey && parsed.baseUrl) {
              this.providers.push({
                key: parsed.apiKey,
                baseUrl: parsed.baseUrl,
                model: parsed.model || "gpt-4o-mini",
              });
              console.log(`Fournisseur IA ajouté : ${parsed.baseUrl} (modèle: ${parsed.model})`);
            } else {
              console.warn("Fournisseur IA ignoré : clé ou URL manquante");
            }
          }
        }
      } catch (e) {
        console.error("Erreur lors du parsing de AI_PROVIDERS_JSON :", e.message);
      }
    }

    // Fallback ou variables individuelles (Google AI Studio, Grok/xAI, OpenAI)
    const googleApiKey = process.env.GOOGLE_AI_KEY;
    const grokApiKey = process.env.GROK_API_KEY;
    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";

    if (googleApiKey) {
      this.providers.push({
        key: googleApiKey,
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        model: process.env.GOOGLE_MODEL || "gemini-1.5-flash"
      });
      console.log("Fournisseur Google AI Studio (Gemini) configuré");
    }

    if (grokApiKey) {
      this.providers.push({
        key: grokApiKey,
        baseUrl: "https://api.x.ai/v1",
        model: process.env.GROK_MODEL || "grok-beta"
      });
      console.log("Fournisseur Grok (xAI) configuré");
    }

    if (apiKey && this.providers.length === 0) {
      this.providers.push({
        key: apiKey,
        baseUrl: baseUrl,
        model: process.env.OPENAI_MODEL || "gpt-4o-mini"
      });
      console.log("Fournisseur OpenAI configuré");
    }

    if (this.providers.length === 0) {
      console.warn("Aucun fournisseur IA configuré — les requêtes IA échoueront");
    } else {
      console.log(` ${this.providers.length} fournisseur(s) IA configuré(s)`);
    }

  /**
   * Obtenir le fournisseur actuel (round-robin)
   */
  getCurrent() {
    if (this.providers.length === 0) return null;
    return this.providers[this.currentIndex];
  }

  /**
   * Passer au fournisseur suivant (round-robin)
   */
  next() {
    if (this.providers.length === 0) return;
    this.currentIndex = (this.currentIndex + 1) % this.providers.length;
  }

  /**
   * Faire bascule vers le fournisseur suivant en cas d'erreur.
   * À appeler lorsqu'on reçoit une erreur rétryable (401, 403, 408, 429, 5xx, timeout).
   * Retourne true si un fournisseur suivant a été sélectionné, false sinon.
   */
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
  return [
    401, // Non autorisé - clé invalide
    403, // Interdit - clé refusée
    408, // Délai dépassé
    429, // Trop de requêtes
    500, 502, 503, 504 // Erreurs serveur
  ].includes(statusCode);
}

/* ── Point de terminaison IA ────────────────────────────────────────────── */

app.post("/api/ai/chat", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20 ||
      !messages.every((message) => message && ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string" && message.content.trim().length > 0 && message.content.length <= 16000)) {
    return res.status(400).json({ error: "La conversation est vide ou contient un message invalide ou trop long." });
  }

  // Essayer avec chaque fournisseur en rotation jusqu'à épuisement
  let attempts = 0;
  const maxAttempts = aiProviders.providers.length || 1;

  while (attempts < maxAttempts) {
    const provider = aiProviders.getCurrent();
    if (!provider) {
      return res.status(503).json({ error: "Aucun fournisseur IA disponible." });
    }

    const baseUrl = provider.baseUrl;
    const apiKey = provider.key; // jamais loggé
    const model = provider.model;

    try {
      const base = new URL(baseUrl);
      const response = await fetch(`${base.toString().replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // JAMAIS logger la clé ; on l'envoie directement
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({ model: model, messages }),
        signal: AbortSignal.timeout(30000)
      });

      const statusCode = response.status;

      if (response.ok) {
        const result = await response.json();
        const reply = result.choices?.[0]?.message?.content;
        if (typeof reply !== "string" || !reply.trim()) {
          // Réessayer avec le fournisseur suivant
          aiProviders.next();
          attempts++;
          continue;
        }
        return res.json({ modelUsed: model, reply: reply.trim() });
      }

      // Gestion de la bascule automatique
      if (isRetryableError(statusCode)) {
        // Ne JAMAIS logger la clé API, seulement le code d'état
        console.error("Fournisseur IA retour statut %d, bascule vers le suivant", statusCode);
        aiProviders.next();
        attempts++;
        if (attempts >= maxAttempts) {
          return res.status(502).json({ error: "Tous les fournisseurs IA ont refusé la requête. Réessaie plus tard." });
        }
        continue; // Essayer le fournisseur suivant
      }

      // Erreur non rétryable (400, 404, etc.)
      console.error("Fournisseur IA erreur non rétryable : %d", statusCode);
      return res.status(502).json({ error: "Le fournisseur IA a refusé la requête. Vérifie sa configuration." });

    } catch (fetchError) {
      // Erreur réseau / timeout
      console.error("Erreur requête fournisseur IA :", fetchError.message);
      aiProviders.next();
      attempts++;
      if (attempts >= maxAttempts) {
        return res.status(502).json({ error: "Tous les fournisseurs IA sont injoignables. Réessaie plus tard." });
      }
      continue; // Essayer le fournisseur suivant
    }
  }

  // Si on sort de la boucle sans succès
  return res.status(502).json({ error: "Tous les fournisseurs IA ont échoué. Réessaie plus tard." });
});

const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
}) : null;
const openAIBaseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const openAIModel = process.env.OPENAI_MODEL || "gpt-4o-mini";
const sharedStateRef = db ? db.collection("sharedData").doc("state") : null;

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
      const shared = sharedSnapshot.exists ? { ...defaultSharedState(), ...sharedSnapshot.data() } : defaultSharedState();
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
      const threads = shared.threads.map((thread) => {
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
      transaction.set(sharedStateRef, {
        ...shared,
        accounts,
        library: shared.library.map((item) => ({ ...item, depositorId: replaceId(item.depositorId) })),
        offers: shared.offers.map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        received: shared.received.map((item) => ({ ...item, ownerId: replaceId(item.ownerId), applicantId: replaceId(item.applicantId) })),
        projects: shared.projects.map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        posts: shared.posts.map((item) => ({
          ...item, authorId: replaceId(item.authorId),
          helpers: (item.helpers || []).map((helper) => ({ ...helper, id: replaceId(helper.id) }))
        })),
        proposals: shared.proposals.map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        verified: shared.verified.map((item) => ({ ...item, ownerId: replaceId(item.ownerId) })),
        threads, session: null, revision: Number(shared.revision || 0) + 1,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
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
      const stored = snapshot.exists ? snapshot.data() : {};
      const { revision: storedRevision, updatedAt, ...state } = stored;
      const accounts = (state.accounts || []).map(withoutLegacyCredentials);
      const canonical = { ...defaultSharedState(), ...state, accounts, session: null };
      const revision = Number(storedRevision || 0);
      if (snapshot.exists && !sameValue(state.accounts || [], accounts)) {
        transaction.set(sharedStateRef, {
          ...canonical, revision: revision + 1,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return { data: publicSharedState(canonical, requestIdentity(req)), revision: revision + 1 };
      }
      void updatedAt;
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
      const previous = snapshot.exists ? { ...defaultSharedState(), ...snapshot.data() } : defaultSharedState();
      const currentRevision = Number(previous.revision || 0);
      if (revision !== currentRevision) throw new ApiError(409, "Les données ont changé depuis leur chargement. Recharge la page avant de réessayer.");
      const identity = requestIdentity(req);
      const prepared = prepareSharedChanges(previous, incoming, identity);
      if (JSON.stringify(prepared).length > 850000) throw new ApiError(413, "Les données partagées dépassent la limite autorisée.");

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
      transaction.set(sharedStateRef, {
        ...prepared, session: null, revision: nextRevision,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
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


app.post("/api/documents/upload", verifyFirebaseToken, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    if (!db || !supabase) {
      return res.status(500).json({ error: "Firestore or Supabase storage not initialized" });
    }

    const uid = req.user.uid;
    const visibility = req.body.visibility || "private";
    const title = req.body.title || req.file.originalname;
    const docId = req.body.docId || crypto.randomUUID();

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

app.delete("/api/documents/:docId", verifyFirebaseToken, async (req, res) => {
  try {
    const { docId } = req.params;
    const uid = req.user.uid;

    if (!db || !supabase) {
      return res.status(500).json({ error: "Firestore or Supabase storage not initialized" });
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
      const shared = sharedSnapshot.exists ? { ...defaultSharedState(), ...sharedSnapshot.data() } : defaultSharedState();
      if (shared.accounts.some((account) => String(account.email).toLowerCase() === email)) {
        throw new ApiError(409, "Un compte existe déjà avec cette adresse.");
      }
      const now = new Date().toISOString();
      transaction.create(userRef, {
        uid: user.uid, email, name, role: "admin", status: "Actif", emailVerified: true,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      transaction.set(sharedStateRef, {
        ...shared,
        accounts: [...shared.accounts, { id: user.uid, email, name, role: "admin", status: "Actif", emailVerified: true, createdAt: now }],
        session: null,
        revision: Number(shared.revision || 0) + 1,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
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
        const state = stateSnapshot.exists ? { ...defaultSharedState(), ...stateSnapshot.data() } : defaultSharedState();
        transaction.delete(userRef);
        transaction.set(sharedStateRef, {
          ...state,
          accounts: state.accounts.filter((account) => account.id !== uid),
          session: null,
          revision: Number(state.revision || 0) + 1,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      });
      return res.json({ ok: true });
    }
    const status = action === "suspend" ? "Suspendu" : "Actif";
    await admin.auth().updateUser(uid, { disabled: action === "suspend" });
    if (action === "suspend") await admin.auth().revokeRefreshTokens(uid);
    await db.runTransaction(async (transaction) => {
      const stateSnapshot = await transaction.get(sharedStateRef);
      const state = stateSnapshot.exists ? { ...defaultSharedState(), ...stateSnapshot.data() } : defaultSharedState();
      transaction.set(userRef, { status, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      transaction.set(sharedStateRef, {
        ...state,
        accounts: state.accounts.map((account) => account.id === uid ? { ...account, status } : account),
        session: null,
        revision: Number(state.revision || 0) + 1,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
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
    const item = (snapshot.exists ? snapshot.data().library || [] : []).find((entry) => entry.id === req.params.documentId);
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
    const item = (snapshot.exists ? snapshot.data().library || [] : []).find((entry) => entry.id === req.params.documentId);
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
    const thread = (snapshot.exists ? snapshot.data().threads || [] : []).find((item) => item.id === threadId);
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
      await db.collection("chat_attachments").doc(`${threadId}__${messageId}`).create({
        threadId, messageId, ownerId: req.user.uid, path, fileName, contentType, fileSize: req.file.size,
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
    const thread = (snapshot.exists ? snapshot.data().threads || [] : []).find((item) => item.id === threadId);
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

app.post("/api/ai/chat", verifyFirebaseToken, requireActiveUser, async (req, res) => {
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20 ||
      !messages.every((message) => message && ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string" && message.content.trim().length > 0 && message.content.length <= 16000)) {
    return res.status(400).json({ error: "La conversation est vide ou contient un message invalide ou trop long." });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "Le secret OPENAI_API_KEY n’est pas configuré sur le backend Render." });
  }
  let baseUrl;
  try {
    baseUrl = new URL(openAIBaseUrl);
  } catch {
    return res.status(503).json({ error: "OPENAI_BASE_URL doit être une URL valide." });
  }
  if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost") {
    return res.status(503).json({ error: "OPENAI_BASE_URL doit utiliser HTTPS." });
  }
  try {
    const response = await fetch(`${baseUrl.toString().replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: openAIModel, messages }),
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) {
      console.error("OpenAI-compatible API returned status:", response.status);
      return res.status(502).json({ error: "Le fournisseur IA a refusé la requête. Vérifie sa configuration." });
    }
    const result = await response.json();
    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({ error: "Le fournisseur IA n’a pas renvoyé de réponse exploitable." });
    }
    return res.json({ modelUsed: openAIModel, reply: reply.trim() });
  } catch (error) {
    console.error("OpenAI-compatible API request failed:", error);
    return res.status(502).json({ error: "Le fournisseur IA est injoignable. Réessaie plus tard." });
  }
});

app.listen(PORT, () => {
  console.log(`Student World AI backend running on port ${PORT}`);
  const cleanupTimer = setInterval(() => { void cleanupExpiredChatAttachments(); }, 60 * 60 * 1000);
  cleanupTimer.unref();
});
