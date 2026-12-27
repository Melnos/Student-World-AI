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
  textSize?: "normal" | "confort" | "grand";
  audioRate?: number;
  autoPlayAudio?: boolean;
  savedLibraryIds?: string[];
  shopTheme?: "default" | "emerald" | "sunset";
  notifyStreak?: boolean;
};
export const defaultPrefs: Prefs = {
  showEmail: false, showPhone: false, profileVisible: true, sharePresence: false,
  notifyHelp: true, notifyMessages: true, notifyOffers: true, achievementToasts: true, theme: "clair", reduceMotion: false,
  uiLang: "en",
  mobileNav: ["tableau-de-bord", "opportunites", "bibliotheque", "apprentissage-langues", "messages"],
  navOrder: "custom",
  textSize: "normal",
  audioRate: 0.95,
  autoPlayAudio: false,
  savedLibraryIds: [],
  shopTheme: "default",
  notifyStreak: true,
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
  phoneVerified?: boolean | undefined;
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
export type ChatMessage = { id: string; authorId: string; text: string; at: string; attachment?: ChatAttachment; readBy?: string[]; viewOnce?: boolean; viewedBy?: string[] };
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
  return { ...shared, log: [entry, ...shared.log].slice(0, 200) };
}

export function homePage(role: Role): PageId {
  if (role === "superadmin" || role === "admin") return "administration";
  if (role === "organization") return "espace-organisation";
  return "tableau-de-bord";
}

export function isDeadlineExpired(deadline?: string): boolean {
  if (!deadline || !deadline.trim()) return false;
  const raw = deadline.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}` < today;
  }
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return false;
  const d = new Date(parsed);
  const parsedIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return parsedIso < today;
}

const STUDENT_PAGES: PageId[] = ["tableau-de-bord", "opportunites", "detail-offre", "suivi-candidatures", "calendrier", "suivi-etudes", "bibliotheque", "espace-travail", "assistant-ia", "communaute", "messages", "progression", "notifications", "parametres", "apprentissage-langues", "lecon-langue"];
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

// ——— Points, arbre de compétences exigeant & progrès ———
export type ExtraStats = {
  langLessons?: number;
  langStreak?: number;
  langLanguages?: number;
  langXp?: number;
  savedBooks?: number;
};

export type Stats = {
  deposits: number;
  savedBooks: number;
  projects: number;
  projectFiles: number;
  posts: number;
  helps: number;
  messages: number;
  applications: number;
  profileComplete: boolean;
  langLessons: number;
  langStreak: number;
  langLanguages: number;
  langXp: number;
};

export function statsFor(shared: Shared, account: Account, applications = 0, extra: ExtraStats = {}): Stats {
  const mine = shared.projects.filter((p) => p.ownerId === account.id);
  const savedCount = extra.savedBooks ?? (account.prefs?.savedLibraryIds?.length ?? 0);
  return {
    deposits: shared.library.filter((i) => i.depositorId === account.id).length,
    savedBooks: savedCount,
    projects: mine.length,
    projectFiles: mine.reduce((n, p) => n + p.files.length, 0),
    posts: shared.posts.filter((p) => p.authorId === account.id).length,
    helps: shared.posts.reduce((n, p) => n + p.helpers.filter((h) => h.id === account.id).length, 0),
    messages: shared.threads.reduce((n, t) => n + t.messages.filter((m) => m.authorId === account.id).length, 0),
    applications,
    profileComplete: Boolean(account.photo && account.phone && account.bio && account.bio.trim().length >= 15),
    langLessons: extra.langLessons ?? 0,
    langStreak: extra.langStreak ?? 0,
    langLanguages: extra.langLanguages ?? 0,
    langXp: extra.langXp ?? 0,
  };
}

export function totalPoints(s: Stats): number {
  return (
    s.deposits * 10 +
    s.savedBooks * 2 +
    s.projects * 15 +
    s.projectFiles * 2 +
    s.posts * 4 +
    s.helps * 10 +
    Math.min(s.messages, 60) +
    s.applications * 6 +
    (s.profileComplete ? 20 : 0) +
    s.langXp
  );
}

export type Achievement = {
  id: string;
  branch: string;
  tier: 1 | 2 | 3;
  rare?: boolean;
  prereqId?: string;
  title: string;
  text: string;
  requirement: string;
  icon: string;
  progress: (s: Stats) => { current: number; target: number };
  test: (s: Stats) => boolean;
};

export const ACHIEVEMENTS: Achievement[] = [
  // Branche Bibliothèque (exigeant : 15 dépôts pour Bibliothécaire !)
  { id: "first-deposit", branch: "Bibliothèque", tier: 1, title: "Premier dépôt", text: "Dépose 3 documents utiles dans la bibliothèque.", requirement: "3 dépôts", icon: "upload_file", progress: (s) => ({ current: Math.min(s.deposits, 3), target: 3 }), test: (s) => s.deposits >= 3 },
  { id: "deposits-5", branch: "Bibliothèque", tier: 2, prereqId: "first-deposit", title: "Contributeur", text: "Atteins 8 documents partagés et 3 livres enregistrés.", requirement: "8 dépôts", icon: "auto_stories", progress: (s) => ({ current: Math.min(s.deposits, 8), target: 8 }), test: (s) => s.deposits >= 8 },
  { id: "deposits-10", branch: "Bibliothèque", tier: 3, rare: true, prereqId: "deposits-5", title: "Bibliothécaire", text: "15 documents déposés : tu débloques le statut Bibliothécaire !", requirement: "15 dépôts", icon: "local_library", progress: (s) => ({ current: Math.min(s.deposits, 15), target: 15 }), test: (s) => s.deposits >= 15 },

  // Branche Langues (Duolingo-style)
  { id: "lang-start", branch: "Langues", tier: 1, title: "Premiers mots", text: "Termine 3 leçons interactives de langue.", requirement: "3 leçons", icon: "translate", progress: (s) => ({ current: Math.min(s.langLessons, 3), target: 3 }), test: (s) => s.langLessons >= 3 },
  { id: "lang-streak", branch: "Langues", tier: 2, prereqId: "lang-start", title: "Régulier", text: "Maintiens une série active de 7 jours ou termine 12 leçons.", requirement: "7 jours ou 12 leçons", icon: "local_fire_department", progress: (s) => ({ current: Math.min(Math.max(s.langStreak, Math.floor(s.langLessons * 7 / 12)), 7), target: 7 }), test: (s) => s.langStreak >= 7 || s.langLessons >= 12 },
  { id: "lang-polyglot", branch: "Langues", tier: 3, rare: true, prereqId: "lang-streak", title: "Polyglotte", text: "Pratique 3 langues et complète 25 leçons au total.", requirement: "3 langues & 25 leçons", icon: "public", progress: (s) => ({ current: Math.min(s.langLessons, 25), target: 25 }), test: (s) => s.langLanguages >= 3 && s.langLessons >= 25 },

  // Branche Espace de travail
  { id: "first-project", branch: "Espace de travail", tier: 1, title: "Premier projet", text: "Crée 2 projets organisés dans ton espace.", requirement: "2 projets", icon: "rocket_launch", progress: (s) => ({ current: Math.min(s.projects, 2), target: 2 }), test: (s) => s.projects >= 2 },
  { id: "projects-5", branch: "Espace de travail", tier: 2, prereqId: "first-project", title: "Bâtisseur", text: "Mène 6 projets et enregistre 5 livres dans ton espace.", requirement: "6 projets", icon: "construction", progress: (s) => ({ current: Math.min(s.projects, 6), target: 6 }), test: (s) => s.projects >= 6 },
  { id: "files-20", branch: "Espace de travail", tier: 3, rare: true, prereqId: "projects-5", title: "Archiviste", text: "Range 30 fichiers compressés dans tes projets.", requirement: "30 fichiers", icon: "inventory_2", progress: (s) => ({ current: Math.min(s.projectFiles, 30), target: 30 }), test: (s) => s.projectFiles >= 30 },

  // Branche Entraide
  { id: "first-post", branch: "Entraide", tier: 1, title: "Main levée", text: "Partage 2 questions ou pistes avec la communauté.", requirement: "2 publications", icon: "front_hand", progress: (s) => ({ current: Math.min(s.posts, 2), target: 2 }), test: (s) => s.posts >= 2 },
  { id: "first-help", branch: "Entraide", tier: 2, prereqId: "first-post", title: "Coup de main", text: "Propose ton aide concrète à 5 étudiants.", requirement: "5 aides", icon: "volunteer_activism", progress: (s) => ({ current: Math.min(s.helps, 5), target: 5 }), test: (s) => s.helps >= 5 },
  { id: "helps-5", branch: "Entraide", tier: 3, rare: true, prereqId: "first-help", title: "Mentor", text: "Aide 15 étudiants différents : badge rare communautaire.", requirement: "15 aides", icon: "diversity_3", progress: (s) => ({ current: Math.min(s.helps, 15), target: 15 }), test: (s) => s.helps >= 15 },

  // Branche Messages & Réseau
  { id: "first-message", branch: "Messages", tier: 1, title: "Brise-glace", text: "Échange 10 messages dans la messagerie.", requirement: "10 messages", icon: "chat", progress: (s) => ({ current: Math.min(s.messages, 10), target: 10 }), test: (s) => s.messages >= 10 },
  { id: "messages-50", branch: "Messages", tier: 2, prereqId: "first-message", title: "Connecteur", text: "Atteins 50 messages envoyés dans tes groupes et échanges.", requirement: "50 messages", icon: "forum", progress: (s) => ({ current: Math.min(s.messages, 50), target: 50 }), test: (s) => s.messages >= 50 },

  // Branche Candidatures & Profil
  { id: "profile", branch: "Candidatures", tier: 1, title: "Profil vérifiable", text: "Ajoute photo, téléphone et une bio d’au moins 15 caractères.", requirement: "Photo + tél + bio", icon: "verified_user", progress: (s) => ({ current: s.profileComplete ? 1 : 0, target: 1 }), test: (s) => s.profileComplete },
  { id: "first-application", branch: "Candidatures", tier: 2, prereqId: "profile", title: "Candidat actif", text: "Suis sérieusement 3 candidatures.", requirement: "3 candidatures", icon: "assignment_turned_in", progress: (s) => ({ current: Math.min(s.applications, 3), target: 3 }), test: (s) => s.applications >= 3 },
  { id: "applications-5", branch: "Candidatures", tier: 3, rare: true, prereqId: "first-application", title: "Persévérant", text: "Pilote 10 candidatures complètes vers des offres vérifiées.", requirement: "10 candidatures", icon: "workspace_premium", progress: (s) => ({ current: Math.min(s.applications, 10), target: 10 }), test: (s) => s.applications >= 10 },
];

