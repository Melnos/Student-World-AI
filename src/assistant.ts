import { backendRequest } from "./backendApi";
import { firebaseAuth } from "./firebase";

export type AssistantChatMessage = { role: "user" | "assistant"; content: string };
export type AssistantReply = { modelUsed: string; reply: string };

async function requestLocalAssistant(messages: AssistantChatMessage[]): Promise<AssistantReply> {
  let response: Response;
  try {
    response = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    });
  } catch {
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

export async function askAssistant(messages: AssistantChatMessage[]): Promise<AssistantReply> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "");
  if (baseUrl && firebaseAuth?.currentUser) {
    try {
      return await backendRequest<AssistantReply>("/api/ai/chat", { messages });
    } catch (error) {
      try {
        return await requestLocalAssistant(messages);
      } catch {
        throw error;
      }
    }
  }
  return requestLocalAssistant(messages);
}
