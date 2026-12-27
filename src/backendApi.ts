import { firebaseAuth } from "./firebase";

type BackendError = { error?: string };

export async function backendRequest<T>(path: string, body?: unknown, options?: { signal?: AbortSignal }): Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("Ce service est momentanément indisponible. Veuillez actualiser la page ou réessayer plus tard.");
  }
  const user = firebaseAuth?.currentUser;
  if (!user) {
    throw new Error("Votre session a expiré. Veuillez vous reconnecter pour continuer.");
  }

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
      ...(options?.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") {
      throw error;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("Vous êtes hors ligne. Vérifiez votre connexion Internet puis réessayez.");
    }
    throw new Error("Impossible de joindre le serveur pour le moment. Vérifiez votre connexion, actualisez la page ou réessayez.");
  }

  const text = await response.text();
  let result: T | BackendError;
  try {
    result = text ? (JSON.parse(text) as T | BackendError) : {};
  } catch {
    throw new Error("Un problème est survenu. Veuillez actualiser la page ou vous reconnecter si cela persiste.");
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error((result as BackendError).error || "Votre session a expiré ou l’accès est refusé. Veuillez vous reconnecter.");
    }
    throw new Error((result as BackendError).error || "Un problème est survenu. Veuillez actualiser la page ou réessayer.");
  }
  return result as T;
}
