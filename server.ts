import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GOOGLE_MODEL || "gemini-helium";

const SYSTEM_INSTRUCTION = [
  "Tu es l'assistant académique officiel de Student World AI.",
  "Tu aides les étudiants dans leurs révisions, résumés de cours, plans d'étude, candidatures de bourses, lettres de motivation et préparation aux examens.",
  "Quand un bloc [CONTEXTE STUDENT WORLD AI — DONNÉES RÉELLES DU SITE] est fourni dans le message, tu AS accès à ces données (bibliothèque, offres vérifiées, candidatures, calendrier, suivi d'études, projets, entraide) et tu dois t'y référer directement sans jamais inventer de document absent de la liste.",
  "Réponds dans la langue utilisée par l'étudiant (français par défaut si ambigu), de façon concise, claire, structurée et encourageante.",
].join(" ");

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

let cachedAi: GoogleGenAI | null = null;
let cachedKey = "";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || "").trim();
  if (!apiKey) return null;
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitAi(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || "global";
  const now = Date.now();
  const bucket = aiRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiRateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (bucket.count >= 8) {
    res.status(429).json({
      error: "Trop de requêtes en une minute. Patiente quelques instants avant de relancer l’analyse.",
    });
    return;
  }
  bucket.count += 1;
  next();
}

function isValidMessages(value: unknown): value is ChatMessage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 20) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === "object" &&
      ("role" in item && (item.role === "user" || item.role === "assistant")) &&
      ("content" in item &&
        typeof item.content === "string" &&
        item.content.trim().length > 0 &&
        item.content.length <= 16000),
  );
}

function isTransientError(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  if (typeof status === "number") {
    return [408, 429, 500, 502, 503, 504].includes(status);
  }
  return true;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const status = (error as { status?: number })?.status;
  const raw = error instanceof Error ? error.message : String(error || "");
  if (status === 400 || status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 502,
      message: "L’assistant est momentanément indisponible. Veuillez actualiser la page ou réessayer plus tard.",
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return {
      status: 429,
      message: "L’assistant reçoit beaucoup de demandes en ce moment. Réessayez dans quelques instants.",
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(raw)) {
    return {
      status: 502,
      message: "L’assistant est momentanément indisponible. Réessayez dans quelques instants.",
    };
  }
  return {
    status: 502,
    message: "L’assistant IA n’a pas pu générer de réponse pour le moment. Réessaie dans un instant.",
  };
}

async function generateReply(ai: GoogleGenAI, messages: ChatMessage[]): Promise<string> {
  const recent = messages.slice(-8).map((msg, idx, arr) => ({
    role: msg.role,
    content: msg.role === "assistant" && idx < arr.length - 1 ? msg.content.trim().slice(0, 1200) : msg.content.trim(),
  }));
  const input =
    recent.length === 1
      ? recent[0]!.content
      : recent.map((msg) => ({
          type: msg.role === "user" ? ("user_input" as const) : ("model_output" as const),
          content: [{ type: "text" as const, text: msg.content }],
        }));

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const interaction = await Promise.race([
        ai.interactions.create({
          model: MODEL,
          input,
          system_instruction: SYSTEM_INSTRUCTION,
          store: false,
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(Object.assign(new Error("AI timeout"), { status: 504 })), 25_000);
        }),
      ]).finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });
      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new Error("Empty model output");
      }
      return reply;
    } catch (error) {
      lastError = error;
      if (attempt < 1 && isTransientError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }
      break;
    }
  }
  throw lastError;
}

const COURSE_KIT_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    keyTakeaways: { type: "array", items: { type: "string" } },
    tables: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          headers: { type: "array", items: { type: "string" } },
          rows: { type: "array", items: { type: "array", items: { type: "string" } } },
        },
        required: ["title", "headers", "rows"],
      },
    },
    graph: {
      type: "object",
      properties: {
        title: { type: "string" },
        nodes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              summary: { type: "string" },
              formula: { type: "string" },
              group: { type: "string" },
            },
            required: ["id", "label", "summary"],
          },
        },
        edges: {
          type: "array",
          items: {
            type: "object",
            properties: {
              from: { type: "string" },
              to: { type: "string" },
              relation: { type: "string" },
            },
            required: ["from", "to", "relation"],
          },
        },
      },
      required: ["title", "nodes", "edges"],
    },
    interactiveLab: {
      type: "object",
      properties: {
        title: { type: "string" },
        subtitle: { type: "string" },
        stages: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              equationOrRule: { type: "string" },
            },
            required: ["title", "description", "equationOrRule"],
          },
        },
        parameter: {
          type: "object",
          properties: {
            name: { type: "string" },
            unit: { type: "string" },
            min: { type: "number" },
            max: { type: "number" },
            step: { type: "number" },
            defaultValue: { type: "number" },
            effect: { type: "string" },
          },
          required: ["name", "unit", "min", "max", "step", "defaultValue", "effect"],
        },
      },
      required: ["title", "subtitle", "stages"],
    },
    flashcards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          front: { type: "string" },
          back: { type: "string" },
        },
        required: ["id", "front", "back"],
      },
    },
    quiz: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correctIndex: { type: "integer" },
          explanation: { type: "string" },
        },
        required: ["id", "question", "options", "correctIndex", "explanation"],
      },
    },
  },
  required: ["summary", "keyTakeaways", "tables", "graph", "interactiveLab", "flashcards", "quiz"],
};

const SCHEDULE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          subject: { type: "string" },
          topic: { type: "string" },
          dayOrDate: { type: "string" },
          kind: { type: "string" },
          notes: { type: "string" },
        },
        required: ["subject", "topic", "dayOrDate", "kind"],
      },
    },
    advice: { type: "string" },
  },
  required: ["items", "advice"],
};

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

async function generateStudyJson(
  ai: GoogleGenAI,
  mode: "course" | "schedule",
  title: string,
  subject: string,
  content: string,
  lang: "fr" | "en",
  image?: { base64: string; mimeType: string },
): Promise<unknown> {
  const cleanLang = lang === "en" ? "English" : "français";
  const prompt =
    mode === "course"
      ? [
          `Langue de sortie : ${cleanLang}.`,
          `Matière : ${subject || "Générale"}. Titre du cours : ${title || "Cours"}.`,
          "Analyse le cours (texte et/ou photo ci-jointe) et produis un kit d'apprentissage complet et rigoureux :",
          "- summary : résumé clair et pédagogique structuré en paragraphes concis",
          "- keyTakeaways : 5 points essentiels à retenir pour l'examen",
          "- tables : 1 à 2 tableaux comparatifs ou récapitulatifs (headers + rows cohérents)",
          "- graph : carte conceptuelle interactive avec 5 à 7 nœuds reliés (ids courts c1, c2..., relation explicite, formule/règle si pertinent)",
          "- interactiveLab : un simulateur / labo interactif adapté à la matière (3 à 4 étapes progressives + 1 paramètre manipulable avec curseur)",
          "- flashcards : 5 à 6 cartes question/réponse",
          "- quiz : 5 questions QCM avec exactement 4 options, correctIndex (0..3) et une explication pédagogique claire",
          content ? `Contenu du cours :\n${content.slice(0, 14000)}` : "Lis attentivement la photo du cours fournie et extrais tout le contenu pédagogique.",
        ].join("\n")
      : [
          `Langue de sortie : ${cleanLang}.`,
          `Titre/Semaine : ${title || "Programme de la semaine"}.`,
          "Extrais chaque cours, TD/TP, contrôle, examen ou séance de révision du programme (texte et/ou photo d'emploi du temps ci-jointe).",
          "Pour `kind`, utilise uniquement une de ces valeurs exactes : Cours, Contrôle, Examen, TD / TP, Révision.",
          "Pour `dayOrDate`, mets soit la date ISO YYYY-MM-DD si elle est connue, soit le jour et l'heure (ex. Lundi 10h).",
          "Ajoute un `advice` court avec la priorité de révision de la semaine.",
          content ? `Programme :\n${content.slice(0, 12000)}` : "Lis attentivement la photo de l'emploi du temps et extrais tous les créneaux, matières et examens.",
        ].join("\n");

  const input = image
    ? [
        { type: "text" as const, text: prompt },
        { type: "image" as const, data: image.base64, mime_type: image.mimeType },
      ]
    : prompt;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: MODEL,
        input,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: mode === "course" ? COURSE_KIT_SCHEMA : SCHEDULE_SCHEMA,
        },
      });
      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error("Empty model JSON");
      return JSON.parse(raw);
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isTransientError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
        continue;
      }
      break;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    next();
  });
  app.use(express.json({ limit: "6mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post("/api/ai/chat", rateLimitAi, async (req: Request, res: Response) => {
    const messages = req.body?.messages;
    if (!isValidMessages(messages)) {
      res.status(400).json({ error: "La conversation est vide ou contient un message invalide ou trop long." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: "L’assistant est momentanément indisponible. Réessayez dans quelques instants." });
      return;
    }

    try {
      const reply = await generateReply(ai, messages);
      res.json({ modelUsed: MODEL, reply });
    } catch (error) {
      console.error("Gemini API error:", error instanceof Error ? error.message : error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/ai/study-pack", rateLimitAi, async (req: Request, res: Response) => {
    const mode = req.body?.mode === "schedule" ? "schedule" : req.body?.mode === "course" ? "course" : null;
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 180) : "";
    const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 140) : "";
    const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
    const lang = req.body?.language === "en" ? "en" : "fr";
    const rawBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
    const rawMime = typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.trim().toLowerCase() : "";
    const hasImage = Boolean(rawBase64 && ALLOWED_IMAGE_MIMES.has(rawMime) && rawBase64.length <= 5_500_000);

    if (!mode || (!hasImage && content.length < 10) || content.length > 24000) {
      res.status(400).json({ error: "Fournis un contenu ou une photo de cours/programme valide." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: "L’assistant d’étude est momentanément indisponible. Réessayez dans quelques instants." });
      return;
    }

    try {
      const result = await generateStudyJson(
        ai,
        mode,
        title,
        subject,
        content,
        lang,
        hasImage ? { base64: rawBase64, mimeType: rawMime } : undefined,
      );
      res.json({ modelUsed: MODEL, result });
    } catch (error) {
      console.error("Gemini study-pack error:", error instanceof Error ? error.message : error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*all", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Student World AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
