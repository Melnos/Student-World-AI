import { backendRequest } from "./backendApi";

export type AssistantChatMessage = { role: "user" | "assistant"; content: string };
export type AssistantReply = { modelUsed: string; reply: string };

export async function askAssistant(messages: AssistantChatMessage[]): Promise<AssistantReply> {
  return backendRequest<AssistantReply>("/api/ai/chat", { messages });
}
