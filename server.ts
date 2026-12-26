import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GOOGLE_MODEL || "gemini-helium";

const SYSTEM_INSTRUCTION = [
  "Tu es l'assistant académique officiel de Student World AI.",
  "Tu aides les étudiants dans leurs révisions, résumés de cours, plans d'étude, candidatures de bourses, lettres de motivation et préparation aux examens.",
  "Réponds dans la langue utilisée par l'étudiant (français par défaut si ambigu), de manière claire, structurée, concrète et encourageante.",
  "Ne prétends jamais avoir accès à des documents ou informations privées qui n'ont pas été partagés dans la conversation.",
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
  const input =
    messages.length === 1
      ? messages[0]!.content.trim()
      : messages.map((msg) => ({
          type: msg.role === "user" ? ("user_input" as const) : ("model_output" as const),
          content: [{ type: "text" as const, text: msg.content.trim() }],
        }));

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: MODEL,
        input,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
      });
      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new Error("Empty model output");
      }
      return reply;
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
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post("/api/ai/chat", async (req: Request, res: Response) => {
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
