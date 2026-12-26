import { firebaseAuth } from "./firebase";

type BackendError = { error?: string };

export async function backendRequest<T>(path: string, body?: unknown): Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "");
  if (!baseUrl) throw new Error("Le backend Render n’est pas configuré (VITE_API_BASE_URL).");
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error("Connecte-toi pour continuer.");

  const isMultipart = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        ...(body === undefined || isMultipart ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: isMultipart ? body : JSON.stringify(body) }),
    });
  } catch {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(baseUrl);
    if (isLocalTarget && origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      throw new Error(`Le backend est configuré sur une adresse locale (${baseUrl}), inaccessible depuis ${origin}. Renseigne l’URL publique du backend dans VITE_API_BASE_URL.`);
    }
    throw new Error(`Impossible de joindre le backend (${baseUrl}). Vérifie que le serveur est démarré et que CORS_ORIGIN autorise ${origin}.`);
  }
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
