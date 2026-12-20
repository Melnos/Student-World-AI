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

const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");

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
const ACCOUNTS_KEY = "student-world-ai.demo-accounts.v1";
const SESSION_KEY = "student-world-ai.demo-session.v1";
type DemoAccount = { userId: string; email: string; name: string; role: SignupRole; salt: string; hash: string };

const toHex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
async function digest(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 150_000 }, key, 256));
}
function readAccounts(): DemoAccount[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as DemoAccount[]).filter((a) => a.role === "student" || a.role === "organization") : [];
  } catch { return []; }
}
const toSession = (a: DemoAccount): Session => ({ userId: a.userId, email: a.email, name: a.name, role: a.role, emailVerified: false, mode: "local-demo" });

const localDemoAuth: AuthService = {
  mode: "local-demo",
  async current() {
    const id = localStorage.getItem(SESSION_KEY);
    const account = readAccounts().find((a) => a.userId === id);
    return account ? toSession(account) : null;
  },
  async login(email, password) {
    const account = readAccounts().find((a) => a.email === email.trim().toLowerCase());
    if (!account || (await digest(password, account.salt)) !== account.hash) throw new AuthError("Adresse e-mail ou mot de passe incorrect.");
    localStorage.setItem(SESSION_KEY, account.userId);
    return toSession(account);
  },
  async signup(input) {
    const email = input.email.trim().toLowerCase();
    const accounts = readAccounts();
    if (accounts.some((a) => a.email === email)) throw new AuthError("Un compte existe déjà avec cette adresse e-mail.");
    const salt = crypto.randomUUID();
    const role: SignupRole = input.role === "organization" ? "organization" : "student";
    const account: DemoAccount = { userId: crypto.randomUUID(), email, name: input.name.trim(), role, salt, hash: await digest(input.password, salt) };
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]));
    localStorage.setItem(SESSION_KEY, account.userId);
    return toSession(account);
  },
  async logout() { localStorage.removeItem(SESSION_KEY); },
  async requestPasswordReset() { return { delivered: false }; },
  async resetPassword() { throw new AuthError("La réinitialisation nécessite le service de comptes en ligne."); },
  async verifyEmail() { throw new AuthError("La vérification nécessite le service de comptes en ligne."); },
};

export const authService: AuthService = API ? httpAuth : localDemoAuth;
