import type { OpportunityProposal, PageId, VerifiedOpportunity } from "./types";

export type Role = "student" | "organization" | "admin" | "superadmin";
export type AccountStatus = "Actif" | "Suspendu";
export type OrgVerification = "En attente" | "Vérifiée" | "Refusée";

export type Prefs = {
  showEmail: boolean; showPhone: boolean; profileVisible: boolean; sharePresence: boolean;
  notifyHelp: boolean; notifyMessages: boolean; notifyOffers: boolean; achievementToasts: boolean;
  theme: "clair" | "sombre"; reduceMotion: boolean;
  uiLang: "en" | "fr";
};
export const defaultPrefs: Prefs = {
  showEmail: false, showPhone: false, profileVisible: true, sharePresence: false,
  notifyHelp: true, notifyMessages: true, notifyOffers: true, achievementToasts: true, theme: "clair", reduceMotion: false,
  uiLang: "en",
};
export const prefsOf = (a: Account): Prefs => ({ ...defaultPrefs, ...(a.prefs ?? {}) });

export type Account = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: AccountStatus;
  salt: string;
  hash: string;
  createdAt: string;
  emailVerified: boolean;
  verifyCode?: string | undefined;
  resetCode?: string | undefined;
  photo?: string | undefined;
  phone?: string | undefined;
  bio?: string | undefined;
  prefs?: Partial<Prefs> | undefined;
  student?: { university: string; field: string; specialty: string };
  org?: { type: string; country: string; website: string; contact: string; description: string; verification: OrgVerification };
};

export type OfferKind = "Bourse" | "Stage" | "Emploi" | "Formation" | "Concours" | "Programme" | "Appel à candidatures";
export const OFFER_KINDS: OfferKind[] = ["Bourse", "Stage", "Emploi", "Formation", "Concours", "Programme", "Appel à candidatures"];
export type OfferStatus = "En attente" | "Validée" | "Refusée" | "Retirée";
export type OrgOffer = {
  id: string; ownerId: string; organizer: string; title: string; kind: OfferKind; field: string; country: string;
  deadline: string; officialUrl: string; description: string; status: OfferStatus; createdAt: string; reviewNote: string; reviewedAt: string;
};
export type ApplicantStatus = "Reçue" | "En examen" | "Retenue" | "Refusée";
export const APPLICANT_STATUSES: ApplicantStatus[] = ["Reçue", "En examen", "Retenue", "Refusée"];
export type ReceivedApplication = {
  id: string; offerId: string; offerTitle: string; ownerId: string; applicantId: string; applicantName: string;
  applicantEmail: string; university: string; field: string; specialty: string; status: ApplicantStatus; submittedAt: string; note: string;
};
export type ReportStatus = "Ouvert" | "Traité" | "Rejeté";
export type Report = { id: string; targetId: string; targetLabel: string; reason: string; reporter: string; createdAt: string; status: ReportStatus; resolution: string };
export type LogEntry = { id: string; at: string; actor: string; action: string };
export type PlatformSettings = { registrationOpen: boolean; requireOrgVerification: boolean };

export type Category = { id: string; name: string; icon: string; creatorId?: string | undefined };
export type LibraryItem = {
  id: string; title: string; categoryId: string; author: string; depositorId: string; depositorName: string; depositedAt: string;
  description: string; subject: string; year: string; language: string; fileName: string; fileSize: number;
};
export type ProjectFile = { id: string; path: string; size: number; packedSize: number; gz: boolean; addedAt: string };
export type Project = {
  id: string; ownerId: string; ownerName: string; name: string; description: string; field: string;
  visibility: "Privé" | "Public"; createdAt: string; updatedAt: string; files: ProjectFile[];
};
export type HelpPost = {
  id: string; authorId: string; authorName: string; authorField: string; title: string; detail: string;
  audience: string[]; projectId?: string | undefined; createdAt: string; helpers: { id: string; name: string; at: string }[]; closed: boolean;
};
export type ChatMessage = { id: string; authorId: string; text: string; at: string };
export type Thread = { id: string; kind: "direct" | "group"; name: string; memberIds: string[]; createdBy: string; createdAt: string; messages: ChatMessage[]; reads: Record<string, string> };

export type Shared = {
  accounts: Account[];
  session: { accountId: string; startedAt: number } | null;
  offers: OrgOffer[];
  received: ReceivedApplication[];
  reports: Report[];
  log: LogEntry[];
  proposals: OpportunityProposal[];
  verified: VerifiedOpportunity[];
  settings: PlatformSettings;
  library: LibraryItem[];
  categories: Category[];
  projects: Project[];
  posts: HelpPost[];
  threads: Thread[];
};

export const SHARED_KEY = "student-world-ai.shared.v1";
const SESSION_MS = 12 * 60 * 60 * 1000;

export const emptyShared: Shared = {
  accounts: [], session: null, offers: [], received: [], reports: [], log: [], proposals: [], verified: [],
  settings: { registrationOpen: true, requireOrgVerification: true },
  library: [], categories: [], projects: [], posts: [], threads: [],
};

export function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadShared(): Shared {
  try {
    const raw = window.localStorage.getItem(SHARED_KEY);
    if (!raw) return emptyShared;
    const parsed = JSON.parse(raw) as Partial<Shared>;
    const merged: Shared = { ...emptyShared, ...parsed, settings: { ...emptyShared.settings, ...(parsed.settings ?? {}) } };
    if (merged.session && Date.now() - merged.session.startedAt > SESSION_MS) merged.session = null;
    return merged;
  } catch {
    return emptyShared;
  }
}
export function saveShared(shared: Shared): void {
  try { window.localStorage.setItem(SHARED_KEY, JSON.stringify(shared)); } catch { /* stockage indisponible */ }
}

export function addLog(shared: Shared, actor: string, action: string): Shared {
  const entry: LogEntry = { id: makeId(), at: new Date().toISOString(), actor, action };
  return { ...shared, log: [entry, ...shared.log].slice(0, 500) };
}

// L'adresse du super administrateur se définit à la compilation (variable VITE_SUPERADMIN_EMAIL).
// En mode local ce n'est PAS une sécurité : en production, le rôle doit être attribué et vérifié côté serveur.
const SUPERADMIN_EMAIL = String(import.meta.env?.VITE_SUPERADMIN_EMAIL ?? "").trim().toLowerCase();

export function homePage(role: Role): PageId {
  if (role === "superadmin" || role === "admin") return "administration";
  if (role === "organization") return "espace-organisation";
  return "tableau-de-bord";
}

const STUDENT_PAGES: PageId[] = ["tableau-de-bord", "opportunites", "detail-offre", "suivi-candidatures", "calendrier", "bibliotheque", "espace-travail", "assistant-ia", "communaute", "messages", "progression", "notifications", "parametres", "apprentissage-langues"];
const ORG_PAGES: PageId[] = ["espace-organisation", "organisation-profil", "organisation-publier", "organisation-offres", "candidatures-recues", "organisation-statistiques", "organisation-notifications", "organisation-parametres"];
const ADMIN_PAGES: PageId[] = ["administration", "admin-utilisateurs", "admin-organisations", "admin-validation", "admin-signalements", "admin-statistiques", "admin-journal", "admin-parametres"];
const SUPER_PAGES: PageId[] = ["admin-administrateurs", "admin-outils"];
export const PUBLIC_PAGES: PageId[] = ["accueil", "connexion", "inscription", "mot-de-passe-oublie", "reinitialisation", "verification-email"];

export function canAccess(role: Role, page: PageId): boolean {
  if (page === "messages") return true;
  if (role === "student") return STUDENT_PAGES.includes(page);
  if (role === "organization") return ORG_PAGES.includes(page);
  if (role === "admin") return ADMIN_PAGES.includes(page);
  return ADMIN_PAGES.includes(page) || SUPER_PAGES.includes(page);
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Le mot de passe doit contenir des lettres et des chiffres.";
  return null;
}

function newCode(): string { return String(Math.floor(100000 + Math.random() * 900000)); }
function newSalt(): string { return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }

export async function hashPassword(password: string, salt: string): Promise<string> {
  const text = `${salt}:${password}`;
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export type SignupInput =
  | { type: "student"; name: string; email: string; password: string; university: string; field: string; specialty: string }
  | { type: "organization"; name: string; email: string; password: string; orgType: string; country: string; website: string; contact: string; description: string };

type Result = { shared: Shared; account?: Account; error?: string };

export async function registerAccount(shared: Shared, input: SignupInput): Promise<Result> {
  const email = input.email.trim().toLowerCase();
  if (!shared.settings.registrationOpen) return { shared, error: "Les inscriptions sont momentanément fermées." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { shared, error: "Saisis une adresse e-mail valide." };
  if (shared.accounts.some((a) => a.email === email)) return { shared, error: "Un compte existe déjà avec cette adresse." };
  const problem = passwordProblem(input.password);
  if (problem) return { shared, error: problem };
  const superExists = shared.accounts.some((a) => a.role === "superadmin");
  // Le rôle n'est jamais choisi par l'utilisateur : seul le type étudiant/organisation est proposé.
  const role: Role = SUPERADMIN_EMAIL && email === SUPERADMIN_EMAIL && !superExists ? "superadmin" : input.type === "student" ? "student" : "organization";
  const salt = newSalt();
  const account: Account = {
    id: makeId(), email, name: input.name.trim(), role, status: "Actif", salt, hash: await hashPassword(input.password, salt),
    createdAt: new Date().toISOString(), emailVerified: false, verifyCode: newCode(),
  };
  if (input.type === "student") {
    account.student = { university: input.university.trim(), field: input.field, specialty: input.specialty.trim() };
  } else {
    account.org = { type: input.orgType, country: input.country, website: input.website.trim(), contact: input.contact.trim(), description: input.description.trim(), verification: shared.settings.requireOrgVerification ? "En attente" : "Vérifiée" };
  }
  const next = addLog({ ...shared, accounts: [...shared.accounts, account] }, account.email, `Inscription (${role})`);
  return { shared: next, account };
}

export function verifyEmail(shared: Shared, emailRaw: string, code: string): Result {
  const email = emailRaw.trim().toLowerCase();
  const account = shared.accounts.find((a) => a.email === email);
  if (!account || account.verifyCode !== code.trim()) return { shared, error: "Code invalide." };
  const updated = { ...account, emailVerified: true, verifyCode: undefined };
  return { shared: addLog({ ...shared, accounts: shared.accounts.map((a) => (a.id === account.id ? updated : a)) }, email, "Adresse e-mail vérifiée"), account: updated };
}

export async function login(shared: Shared, emailRaw: string, password: string): Promise<Result & { needsVerification?: boolean }> {
  const email = emailRaw.trim().toLowerCase();
  const account = shared.accounts.find((a) => a.email === email);
  const bad = { shared, error: "Adresse e-mail ou mot de passe incorrect." };
  if (!account) return bad;
  if ((await hashPassword(password, account.salt)) !== account.hash) return bad;
  if (account.status === "Suspendu") return { shared, error: "Ce compte est suspendu. Contacte l’équipe de la plateforme." };
  if (!account.emailVerified) return { shared, account, needsVerification: true, error: "Vérifie d’abord ton adresse e-mail." };
  return { shared: addLog({ ...shared, session: { accountId: account.id, startedAt: Date.now() } }, email, "Connexion"), account };
}

export function logout(shared: Shared, actor: string): Shared {
  return addLog({ ...shared, session: null }, actor, "Déconnexion");
}

export function requestReset(shared: Shared, emailRaw: string): { shared: Shared; code?: string } {
  const email = emailRaw.trim().toLowerCase();
  const account = shared.accounts.find((a) => a.email === email);
  if (!account) return { shared };
  const code = newCode();
  return { shared: addLog({ ...shared, accounts: shared.accounts.map((a) => (a.id === account.id ? { ...a, resetCode: code } : a)) }, email, "Demande de réinitialisation du mot de passe"), code };
}

export async function resetPassword(shared: Shared, emailRaw: string, code: string, password: string): Promise<Result> {
  const email = emailRaw.trim().toLowerCase();
  const account = shared.accounts.find((a) => a.email === email);
  if (!account || !account.resetCode || account.resetCode !== code.trim()) return { shared, error: "Code invalide ou expiré." };
  const problem = passwordProblem(password);
  if (problem) return { shared, error: problem };
  const salt = newSalt();
  const updated: Account = { ...account, salt, hash: await hashPassword(password, salt), resetCode: undefined };
  return { shared: addLog({ ...shared, accounts: shared.accounts.map((a) => (a.id === account.id ? updated : a)) }, email, "Mot de passe réinitialisé"), account: updated };
}

export async function changePassword(shared: Shared, accountId: string, current: string, password: string): Promise<Result> {
  const account = shared.accounts.find((a) => a.id === accountId);
  if (!account) return { shared, error: "Compte introuvable." };
  if ((await hashPassword(current, account.salt)) !== account.hash) return { shared, error: "Le mot de passe actuel est incorrect." };
  const problem = passwordProblem(password);
  if (problem) return { shared, error: problem };
  const salt = newSalt();
  const updated: Account = { ...account, salt, hash: await hashPassword(password, salt) };
  return { shared: addLog({ ...shared, accounts: shared.accounts.map((a) => (a.id === accountId ? updated : a)) }, account.email, "Mot de passe modifié"), account: updated };
}

// Seul un super administrateur peut créer un administrateur.
export async function createAdmin(shared: Shared, actor: Account, input: { name: string; email: string; password: string }): Promise<Result> {
  if (actor.role !== "superadmin") return { shared, error: "Action réservée au super administrateur." };
  const email = input.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { shared, error: "Saisis une adresse e-mail valide." };
  if (shared.accounts.some((a) => a.email === email)) return { shared, error: "Un compte existe déjà avec cette adresse." };
  const problem = passwordProblem(input.password);
  if (problem) return { shared, error: problem };
  const salt = newSalt();
  const account: Account = { id: makeId(), email, name: input.name.trim(), role: "admin", status: "Actif", salt, hash: await hashPassword(input.password, salt), createdAt: new Date().toISOString(), emailVerified: true };
  return { shared: addLog({ ...shared, accounts: [...shared.accounts, account] }, actor.email, `Création de l’administrateur ${email}`), account };
}

// ——— Chat : conversation directe entre deux personnes ———
export function ensureDirectThread(shared: Shared, meId: string, otherId: string): { shared: Shared; threadId: string } {
  const found = shared.threads.find((t) => t.kind === "direct" && t.memberIds.length === 2 && t.memberIds.includes(meId) && t.memberIds.includes(otherId));
  if (found) return { shared, threadId: found.id };
  const thread: Thread = { id: makeId(), kind: "direct", name: "", memberIds: [meId, otherId], createdBy: meId, createdAt: new Date().toISOString(), messages: [], reads: {} };
  return { shared: { ...shared, threads: [thread, ...shared.threads] }, threadId: thread.id };
}
export function unreadCount(shared: Shared, meId: string): number {
  return shared.threads.filter((t) => t.memberIds.includes(meId) && t.messages.some((m) => m.authorId !== meId && m.at > (t.reads[meId] ?? ""))).length;
}

// ——— Points et progrès ———
export type Stats = { deposits: number; projects: number; projectFiles: number; posts: number; helps: number; messages: number; applications: number; profileComplete: boolean };
export function statsFor(shared: Shared, account: Account, applications = 0): Stats {
  const mine = shared.projects.filter((p) => p.ownerId === account.id);
  return {
    deposits: shared.library.filter((i) => i.depositorId === account.id).length,
    projects: mine.length,
    projectFiles: mine.reduce((n, p) => n + p.files.length, 0),
    posts: shared.posts.filter((p) => p.authorId === account.id).length,
    helps: shared.posts.reduce((n, p) => n + p.helpers.filter((h) => h.id === account.id).length, 0),
    messages: shared.threads.reduce((n, t) => n + t.messages.filter((m) => m.authorId === account.id).length, 0),
    applications,
    profileComplete: Boolean(account.photo && account.phone),
  };
}
export function totalPoints(s: Stats): number {
  return s.deposits * 10 + s.projects * 20 + s.projectFiles * 2 + s.posts * 5 + s.helps * 10 + Math.min(s.messages, 50) + s.applications * 5 + (s.profileComplete ? 20 : 0);
}
export type Achievement = { id: string; branch: string; title: string; text: string; icon: string; test: (s: Stats) => boolean };
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-deposit", branch: "Bibliothèque", title: "Premier dépôt", text: "Tu as déposé ton premier document dans la bibliothèque.", icon: "upload_file", test: (s) => s.deposits >= 1 },
  { id: "deposits-5", branch: "Bibliothèque", title: "Contributeur", text: "5 documents déposés dans la bibliothèque.", icon: "auto_stories", test: (s) => s.deposits >= 5 },
  { id: "deposits-10", branch: "Bibliothèque", title: "Bibliothécaire", text: "10 documents déposés : la communauté te dit merci.", icon: "local_library", test: (s) => s.deposits >= 10 },
  { id: "first-project", branch: "Espace de travail", title: "Premier projet", text: "Tu as créé ton premier projet.", icon: "rocket_launch", test: (s) => s.projects >= 1 },
  { id: "projects-5", branch: "Espace de travail", title: "Bâtisseur", text: "5 projets dans ton espace de travail.", icon: "construction", test: (s) => s.projects >= 5 },
  { id: "files-20", branch: "Espace de travail", title: "Archiviste", text: "20 fichiers rangés dans tes projets.", icon: "inventory_2", test: (s) => s.projectFiles >= 20 },
  { id: "first-post", branch: "Entraide", title: "Main levée", text: "Tu as posé ta première demande d’aide.", icon: "front_hand", test: (s) => s.posts >= 1 },
  { id: "first-help", branch: "Entraide", title: "Coup de main", text: "Tu as proposé ton aide pour la première fois.", icon: "volunteer_activism", test: (s) => s.helps >= 1 },
  { id: "helps-5", branch: "Entraide", title: "Mentor", text: "Tu as proposé ton aide 5 fois.", icon: "diversity_3", test: (s) => s.helps >= 5 },
  { id: "first-message", branch: "Messages", title: "Brise-glace", text: "Tu as envoyé ton premier message.", icon: "chat", test: (s) => s.messages >= 1 },
  { id: "first-application", branch: "Candidatures", title: "Candidat", text: "Tu suis ta première candidature.", icon: "assignment_turned_in", test: (s) => s.applications >= 1 },
  { id: "applications-5", branch: "Candidatures", title: "Persévérant", text: "5 candidatures suivies.", icon: "workspace_premium", test: (s) => s.applications >= 5 },
  { id: "profile", branch: "Profil", title: "Profil complet", text: "Photo et téléphone renseignés.", icon: "verified_user", test: (s) => s.profileComplete },
];
