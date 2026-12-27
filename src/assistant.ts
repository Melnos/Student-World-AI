import { backendRequest } from "./backendApi";
import { firebaseAuth } from "./firebase";

export type AssistantChatMessage = { role: "user" | "assistant"; content: string };
export type AssistantReply = { modelUsed: string; reply: string };
export type AskAssistantOptions = {
  signal?: AbortSignal;
  siteContext?: string;
};

const MAX_HISTORY_MESSAGES = 8;
const MAX_MESSAGE_CHARS = 12000;

function prepareMessages(messages: AssistantChatMessage[], siteContext?: string): AssistantChatMessage[] {
  const trimmed = messages.slice(-MAX_HISTORY_MESSAGES).map((item, idx, arr) => {
    const isOlderAssistant = item.role === "assistant" && idx < arr.length - 1;
    const limit = isOlderAssistant ? 1200 : MAX_MESSAGE_CHARS;
    return {
      role: item.role,
      content: item.content.trim().slice(0, limit),
    };
  }).filter((item) => item.content.length > 0);

  if (!trimmed.length || !siteContext?.trim()) return trimmed;

  const lastIndex = trimmed.length - 1;
  if (trimmed[lastIndex]?.role !== "user") return trimmed;

  const contextBlock = siteContext.trim().slice(0, 2400);
  const availableForUser = Math.max(200, MAX_MESSAGE_CHARS - contextBlock.length - 12);
  const userContent = trimmed[lastIndex]!.content.slice(0, availableForUser);

  trimmed[lastIndex] = {
    role: "user",
    content: `${contextBlock}\n\nQuestion : ${userContent}`,
  };
  return trimmed;
}

async function requestLocalAssistant(messages: AssistantChatMessage[], signal?: AbortSignal): Promise<AssistantReply> {
  let response: Response;
  try {
    response = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") {
      throw error;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("Vous êtes hors ligne. Vérifiez votre connexion Internet puis réessayez.");
    }
    throw new Error("L’assistant est momentanément inaccessible. Vérifiez votre connexion puis réessayez.");
  }

  const text = await response.text();
  let result: Partial<AssistantReply> & { error?: string } = {};
  try {
    result = text ? (JSON.parse(text) as Partial<AssistantReply> & { error?: string }) : {};
  } catch {
    throw new Error("Un problème est survenu. Veuillez actualiser la page et réessayer.");
  }

  if (!response.ok || typeof result.reply !== "string" || !result.reply.trim()) {
    throw new Error(result.error || "L’assistant est momentanément indisponible. Réessayez dans quelques instants.");
  }
  return {
    modelUsed: result.modelUsed || "gemini-helium",
    reply: result.reply.trim(),
  };
}

export async function askAssistant(
  messages: AssistantChatMessage[],
  options?: AskAssistantOptions,
): Promise<AssistantReply> {
  const prepared = prepareMessages(messages, options?.siteContext);
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "");
  if (baseUrl && firebaseAuth?.currentUser) {
    try {
      return await backendRequest<AssistantReply>(
        "/api/ai/chat",
        { messages: prepared },
        options?.signal ? { signal: options.signal } : undefined,
      );
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") {
        throw error;
      }
      try {
        return await requestLocalAssistant(prepared, options?.signal);
      } catch (localErr) {
        if ((localErr as { name?: string })?.name === "AbortError") {
          throw localErr;
        }
        throw error;
      }
    }
  }
  return requestLocalAssistant(prepared, options?.signal);
}
