import type { OpportunityProposal, PageId, VerifiedOpportunity } from "./types";
import { backendRequest } from "./backendApi";

export type Role = "student" | "organization" | "admin" | "superadmin";
export type AccountStatus = "Actif" | "Suspendu";
export type OrgVerification = "En attente" | "Vérifiée" | "Refusée";

export type Prefs = {
  showEmail: boolean; showPhone: boolean; profileVisible: boolean; sharePresence: boolean;
  notifyHelp: boolean; notifyMessages: boolean; notifyOffers: boolean; achievementToasts: boolean;
  theme: "clair" | "sombre"; reduceMotion: boolean;
  uiLang: "en" | "fr";
  mobileNav: PageId[];
  navOrder: "frequent" | "custom";
};
export const defaultPrefs: Prefs = {
  showEmail: false, showPhone: false, profileVisible: true, sharePresence: false,
  notifyHelp: true, notifyMessages: true, notifyOffers: true, achievementToasts: true, theme: "clair", reduceMotion: false,
  uiLang: "en",
  mobileNav: ["tableau-de-bord", "opportunites", "bibliotheque", "communaute", "messages"],
  navOrder: "frequent",
};
export const prefsOf = (a: Account): Prefs => ({ ...defaultPrefs, ...(a.prefs ?? {}) });

export type Account = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: AccountStatus;
  salt?: string | undefined;
  hash?: string | undefined;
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
export type ChatAttachment = { id: string; name: string; contentType: string; size: number; expiresAt: string; viewOnce?: boolean; viewedBy?: string[] };
export type ChatMessage = { id: string; authorId: string; text: string; at: string; attachment?: ChatAttachment; readBy?: string[] };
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

export const emptyShared: Shared = {
  accounts: [], session: null, offers: [], received: [], reports: [], log: [], proposals: [], verified: [],
  settings: { registrationOpen: true, requireOrgVerification: true },
  library: [], categories: [], projects: [], posts: [], threads: [],
};

export function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

let sharedRevision = 0;
let sharedSaveQueue: Promise<void> = Promise.resolve();

export async function loadShared(): Promise<Shared> {
  const result = await backendRequest<{ data: Shared; revision: number }>("/api/data/shared");
  sharedRevision = result.revision;
  return { ...emptyShared, ...result.data, session: null };
}

export function watchShared(callback: (shared: Shared) => void, onError: (error: Error) => void): () => void {
  let active = true;
  let loading = false;
  const refresh = async () => {
    if (!active || loading) return;
    loading = true;
    try {
      callback(await loadShared());
    } catch (error) {
      if (active) onError(error instanceof Error ? error : new Error("La synchronisation des données a échoué."));
    } finally {
      loading = false;
    }
  };
  const interval = window.setInterval(() => { void refresh(); }, 15000);
  window.addEventListener("focus", refresh);
  return () => {
    active = false;
    window.clearInterval(interval);
    window.removeEventListener("focus", refresh);
  };
}

export function saveShared(shared: Shared): Promise<void> {
  const safeShared: Shared = {
    ...shared,
    session: null,
    accounts: shared.accounts.map((account) => {
      const { salt, hash, verifyCode, resetCode, ...publicAccount } = account;
      void salt; void hash; void verifyCode; void resetCode;
      return publicAccount;
    }),
  };
  const save = async () => {
    const result = await backendRequest<{ revision: number }>("/api/data/shared", {
      data: safeShared,
      revision: sharedRevision,
    });
    sharedRevision = result.revision;
  };
  const queued = sharedSaveQueue.then(save);
  sharedSaveQueue = queued.catch(() => undefined);
  return queued;
}

export function addLog(shared: Shared, actor: string, action: string): Shared {
  const entry: LogEntry = { id: makeId(), at: new Date().toISOString(), actor, action };
  return { ...shared, log: [entry, ...shared.log].slice(0, 500) };
}

export function homePage(role: Role): PageId {
  if (role === "superadmin" || role === "admin") return "administration";
  if (role === "organization") return "espace-organisation";
  return "tableau-de-bord";
}

const STUDENT_PAGES: PageId[] = ["tableau-de-bord", "opportunites", "detail-offre", "suivi-candidatures", "calendrier", "bibliotheque", "espace-travail", "assistant-ia", "communaute", "messages", "progression", "notifications", "parametres", "apprentissage-langues", "lecon-langue"];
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
  return s.deposits * 5 + s.projects * 10 + s.projectFiles * 1 + s.posts * 3 + s.helps * 5 + Math.min(s.messages, 25) + s.applications * 3 + (s.profileComplete ? 10 : 0);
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
