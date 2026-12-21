/**
 * Couche d'authentification de Student World AI.
 *
 * IMPORTANT — SÉCURITÉ
 * Le navigateur n'est jamais une source de vérité pour les rôles. Deux adaptateurs existent :
 *  - `httpAuth` : parle à un backend (VITE_API_URL). Le serveur émet une session (cookie HttpOnly),
 *    renvoie le rôle réel et applique les permissions sur chaque requête. C'est la seule voie
 *    pour les rôles « admin » et « super_admin » (le super admin est défini côté serveur).
 *  - `localDemoAuth` : démonstration hors ligne. Elle NE PROTÈGE RIEN, ne peut créer que des
 *    comptes « student » ou « organization » et n'émet jamais de rôle administrateur.
 */
export type Role = "student" | "organization" | "admin" | "super_admin";
export type SignupRole = "student" | "organization";

export type Session = { userId: string; email: string; name: string; role: Role; emailVerified: boolean; mode: "server" | "local-demo" };

export type SignupInput = { role: SignupRole; email: string; password: string; name: string };

export class AuthError extends Error {}

export interface AuthService {
  readonly mode: "server" | "local-demo";
  current(): Promise<Session | null>;
  login(email: string, password: string): Promise<Session>;
  signup(input: SignupInput): Promise<Session>;
  logout(): Promise<void>;
  requestPasswordReset(email: string): Promise<{ delivered: boolean }>;
  resetPassword(token: string, password: string): Promise<void>;
  verifyEmail(token: string): Promise<void>;
}

export function homeFor(role: Role): "tableau-de-bord" | "organisation-tableau" | "administration" {
  if (role === "student") return "tableau-de-bord";
  if (role === "organization") return "organisation-tableau";
  return "administration";
}

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function passwordProblem(password: string): string {
  if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Mélange des lettres et au moins un chiffre.";
  return "";
}

const API = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.replace(/\/$/, "");

async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    const init: RequestInit = { method: body === undefined ? "GET" : "POST", credentials: "include" };
    if (body !== undefined) { init.headers = { "Content-Type": "application/json" }; init.body = JSON.stringify(body); }
    response = await fetch(`${API}${path}`, init);
  } catch {
    throw new AuthError("Le serveur est injoignable. Vérifie ta connexion et réessaie.");
  }
  if (response.status === 401 && path === "/auth/me") return null as T;
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload === "object" && payload && "message" in payload ? String((payload as { message: unknown }).message) : "";
    throw new AuthError(message || "La requête a échoué.");
  }
  return payload as T;
}

const httpAuth: AuthService = {
  mode: "server",
  current: () => call<Session | null>("/auth/me"),
  login: (email, password) => call<Session>("/auth/login", { email, password }),
  signup: (input) => call<Session>("/auth/register", input), // le serveur ignore tout rôle autre que student/organization
  logout: async () => { await call("/auth/logout", {}); },
  requestPasswordReset: (email) => call<{ delivered: boolean }>("/auth/forgot", { email }),
  resetPassword: async (token, password) => { await call("/auth/reset", { token, password }); },
  verifyEmail: async (token) => { await call("/auth/verify", { token }); },
};

// ---------- Démo locale (non sécurisée, jamais administrateur) ----------
// Les constantes de démo sont désormais inutilisées car le backend est activé.
// Force l'utilisation du backend de production
export const authService: AuthService = httpAuth;

