import { firebaseAuth } from "./firebase";

type BackendError = { error?: string };

export async function backendRequest<T>(path: string, body?: unknown): Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "");
  if (!baseUrl) throw new Error("Le backend Render n’est pas configuré (VITE_API_BASE_URL).");
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error("Connecte-toi pour continuer.");

  const isMultipart = body instanceof FormData;
  const response = await fetch(`${baseUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      ...(body === undefined || isMultipart ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: isMultipart ? body : JSON.stringify(body) }),
  });
  const text = await response.text();
  let result: T | BackendError;
  try {
    result = text ? JSON.parse(text) as T | BackendError : {};
  } catch {
    throw new Error(`Le backend a renvoyé une réponse invalide (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error((result as BackendError).error || `La requête a échoué (HTTP ${response.status}).`);
  }
  return result as T;
}
