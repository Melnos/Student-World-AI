import { Suspense, lazy, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type {
  AppData,
  Application,
  CalendarEntry,
  Contest,
  LegacyPageId,
  OpportunityProposal,
  PageId,
  StudentProfile,
  VerifiedOpportunity,
} from "./types";
import { emptyAppData, loadAppData, saveAppData } from "./storage";
import { FAMILIES as fields } from "./families";
import type { Prefs } from "./accounts";
import { PUBLIC_PAGES, addLog, canAccess, homePage, loadShared, prefsOf, saveShared, unreadCount, watchShared, emptyShared } from "./accounts";
import type { ReceivedApplication, Report, Shared } from "./accounts";
import type { AuthCtx, AuthView } from "./AuthScreens";
import type { SpaceProps } from "./OrgSpace";
import ScrollLanding from "./Landing";

const AuthScreen = lazy(() => import("./AuthScreens"));
const RoleShell = lazy(() => import("./RoleShell"));
const OrgApplications = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgApplications })));
const OrgDashboard = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgDashboard })));
const OrgNotifications = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgNotifications })));
const OrgOffers = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgOffers })));
const OrgProfile = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgProfile })));
const OrgPublish = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgPublish })));
const OrgStats = lazy(() => import("./OrgSpace").then((m) => ({ default: m.OrgStats })));
const AdminDashboard = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminDashboard })));
const AdminLog = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminLog })));
const AdminOrgs = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminOrgs })));
const AdminReports = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminReports })));
const AdminStats = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminStats })));
const AdminUsers = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminUsers })));
const AdminValidation = lazy(() => import("./AdminSpace").then((m) => ({ default: m.AdminValidation })));
const SuperAdmins = lazy(() => import("./AdminSpace").then((m) => ({ default: m.SuperAdmins })));
const SuperTools = lazy(() => import("./AdminSpace").then((m) => ({ default: m.SuperTools })));
const OpportunityDetailPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.OpportunityDetailPage })));
const ApplicationsBoard = lazy(() => import("./Applications"));
const ChatPage = lazy(() => import("./Chat"));
const HelpHub = lazy(() => import("./Entraide"));
const LibraryHub = lazy(() => import("./Library"));
const StudentNotifications = lazy(() => import("./Notifications"));
const PeopleSearch = lazy(() => import("./People"));
const LangueHub = lazy(() => import("./LangueHub"));
const LearningPage = lazy(() => import("./LearningPage"));
const AdvancementToasts = lazy(() => import("./Progress").then((m) => ({ default: m.AdvancementToasts })));
const ProgressionPage = lazy(() => import("./Progress").then((m) => ({ default: m.ProgressionPage })));
const SettingsHub = lazy(() => import("./SettingsHub"));
const StudyHub = lazy(() => import("./StudyHub"));
const WorkspaceHub = lazy(() => import("./WorkspaceHub"));
const MobileBottomNav = lazy(() => import("./MobileBottomNav"));
import ErrorBoundary from "./components/ErrorBoundary";
import { askAssistant } from "./assistant";
import { extractAssistantFiles, MAX_ASSISTANT_FILES, MAX_ASSISTANT_FILES_SIZE, MAX_EXTRACTED_TEXT } from "./assistantFiles";
import type { AssistantAttachment } from "./assistantFiles";
import { logoutFirebase, watchFirebaseUser } from "./firebaseAuth";
import { firebaseAuth } from "./firebase";
import { Avatar, CountUp, SiteLogo, Sym, safeHttpUrl } from "./ui";
import { ThemeProvider } from "./ThemeContext";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";
import { toUserErrorMessage } from "./userErrors";
import { NOTIF_READ_KEY, buildAccountNotifications, playNotificationSound } from "./notificationEngine";
import type { NotificationItem } from "./notificationEngine";

type UpdateData = (update: (current: AppData) => AppData) => void;

const navigation: { title: string; items: { id: PageId; label: string; icon: string }[] }[] = [
  {
    title: "navStudy",
    items: [
      { id: "tableau-de-bord", label: "dashboard", icon: "dashboard" },
      { id: "opportunites", label: "opportunities", icon: "work_outline" },
      { id: "suivi-candidatures", label: "applicationTracking", icon: "assignment" },
      { id: "calendrier", label: "calendar", icon: "calendar_month" },
      { id: "suivi-etudes", label: "studyTracking", icon: "psychology" },
      { id: "bibliotheque", label: "library", icon: "auto_stories" },
      { id: "espace-travail", label: "workspace", icon: "edit_note" },
      { id: "assistant-ia", label: "assistantIA", icon: "smart_toy" },
      { id: "apprentissage-langues", label: "languages", icon: "translate" },
    ],
  },
  {
    title: "navCommunity",
    items: [
      { id: "communaute", label: "peerSupport", icon: "volunteer_activism" },
      { id: "messages", label: "messages", icon: "chat" },
      { id: "progression", label: "progress", icon: "military_tech" },
      { id: "notifications", label: "notifications", icon: "notifications" },
    ],
  },
  {
    title: "navMyAccount",
    items: [{ id: "parametres", label: "settingsTitle", icon: "settings" }],
  },
];

// Track navigation frequency in localStorage
const NAV_FREQ_KEY = "nav-frequencies";
// Initialize with all PageId keys set to 0
const initNavFrequencies = (): Record<PageId, number> => {
  const base: Record<PageId, number> = {} as Record<PageId, number>;
  // Initialize with all known page IDs from navigation groups
  ;(navigation.flatMap((g) => g.items.map((i) => i.id)) as PageId[]).forEach((id) => {
    base[id] = 0;
  });
  // Also initialize default frequent pages
  DEFAULT_FREQUENT_PAGES.forEach((id) => {
    base[id] = (base[id] ?? 0) + 1;
  });
  return base;
};
function getNavFrequencies(): Record<PageId, number> {
  if (typeof window === "undefined") return initNavFrequencies();
  try {
    const stored = window.localStorage.getItem(NAV_FREQ_KEY);
    const parsed: Record<PageId, number> = stored ? JSON.parse(stored) : {};
    // Ensure all pages have a frequency (default to 0)
    const base = initNavFrequencies();
    // Merge: base provides defaults, parsed overrides with actual values
    const result: Record<PageId, number> = { ...base, ...parsed };
    return result;
  } catch {
    return initNavFrequencies();
  }
}
function recordNavFrequency(pageId: PageId): void {
  if (typeof window === "undefined") return;
  const known = navigation.flatMap((g) => g.items.map((i) => i.id));
  if (!known.includes(pageId)) return;
  try {
    const current = getNavFrequencies();
    current[pageId] = (current[pageId] ?? 0) + 1;
    window.localStorage.setItem(NAV_FREQ_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota/privacy errors
  }
}
// DEFAULT_FREQUENT_PAGES defines which pages are considered frequently visited by default
// These are used to initialize the frequency tracking and can be customized in settings
const DEFAULT_FREQUENT_PAGES: PageId[] = [
  "tableau-de-bord",
  "opportunites",
  "bibliotheque",
  "calendrier",
  "espace-travail",
];

const pageTitleKeys: Partial<Record<PageId, string>> = {
  "tableau-de-bord": "dashboard",
  opportunites: "opportunities",
  "detail-offre": "detailOffre",
  "suivi-candidatures": "applicationTracking",
  concours: "competitionNav",
  calendrier: "calendar",
  "suivi-etudes": "studyTracking",
  bibliotheque: "library",
  "espace-travail": "workspace",
  "assistant-ia": "assistantIA",
  communaute: "peerSupport",
  "groupes-etude": "studyGroups",
  progression: "progress",
  notifications: "notifications",
  profil: "profile",
  parametres: "settingsTitle",
  "apprentissage-langues": "languages",
  "lecon-langue": "languages",
  messages: "messages",
};

const pageCopy: Record<LegacyPageId, { title: string; description: string }> = {
  accueil: {
    title: "Accueil",
    description: "Le campus numérique pour apprendre, entreprendre et s’entraider.",
  },
  connexion: {
    title: "Connexion et inscription",
    description: "Rejoins ton espace étudiant Student World AI.",
  },
  "tableau-de-bord": {
    title: "Tableau de bord",
    description: "Retrouve tes démarches et les prochaines étapes de ton parcours.",
  },
  opportunites: {
    title: "Opportunités",
    description: "Des offres sourcées avec leurs conditions et leurs liens officiels.",
  },
  "detail-offre": {
    title: "Détail d’une offre",
    description: "Toutes les informations utiles avant de préparer ta candidature.",
  },
  "suivi-candidatures": {
    title: "Mes candidatures",
    description: "Garde le fil de tes dossiers et de leurs dates limites.",
  },
  concours: {
    title: "Concours & compétitions",
    description: "Repère les rendez-vous qui correspondent à tes ambitions.",
  },
  calendrier: {
    title: "Mon calendrier",
    description: "Les échéances de tes candidatures et tes dates importantes.",
  },
  bibliotheque: {
    title: "Bibliothèque",
    description: "Retrouve tes supports de cours et classe tes documents.",
  },
  "espace-travail": {
    title: "Espace de travail",
    description: "Prépare tes notes et organise tes prochaines tâches.",
  },
  "assistant-ia": {
    title: "Assistant IA",
    description: "Pose tes questions et prépare tes candidatures.",
  },
  "simulateur-entretien": {
    title: "Simulateur d’entretien IA",
    description: "Entraîne-toi à présenter ton parcours et tes motivations.",
  },
  communaute: {
    title: "Entraide étudiante",
    description: "Pose une question, partage une piste et progresse ensemble.",
  },
  "groupes-etude": {
    title: "Groupes d’étude",
    description: "Retrouve des étudiants qui révisent les mêmes matières.",
  },
  progression: {
    title: "Ma progression",
    description: "Visualise les étapes que tu as déjà franchies.",
  },
  notifications: {
    title: "Notifications",
    description: "Tes rappels et les nouveautés de ton espace étudiant.",
  },
  profil: {
    title: "Mon profil",
    description: "Tes informations et tes préférences de présence.",
  },
  parametres: {
    title: "Paramètres",
    description: "Personnalise ton expérience et tes préférences.",
  },
  "espace-organisation": {
    title: "Espace organisation",
    description: "Présente ton organisation et prépare tes offres.",
  },
  "candidatures-recues": {
    title: "Candidatures reçues",
    description: "Consulte les dossiers transmis à ton organisation.",
  },
  administration: {
    title: "Administration",
    description: "Contrôle les propositions avant leur publication.",
  },
};

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function localDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string): string {
  if (!value) return "Date à préciser";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Date invalide";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function Icon({ children }: { children: string }) {
  const symbols: Record<string, string> = {
    "⌂": "home",
    "◎": "work_outline",
    "▤": "article",
    "◇": "emoji_events",
    "▦": "calendar_month",
    "♡": "volunteer_activism",
    "✳": "auto_awesome",
    "●": "account_circle",
    "ⓘ": "info",
    "＋": "add",
    "◉": "visibility",
  };
  return (
    <Sym>{symbols[children] ?? children}</Sym>
  );
}

function ActionButton({
  children,
  onClick,
  kind = "primary",
  type = "button",
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "secondary" | "quiet" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      className={`button button-${kind}`}
      type={type}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-heading">
          <h2>{title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Fermer"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function PageHeading({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description: string;
  action?: ReactNode;
}) {
  const { language } = useLanguage();
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{t("appName", language)} · {t("studentSpace", language)}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {action}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon>{icon}</Icon>
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

function ModalForm({
  title,
  onClose,
  onSubmit,
  children,
  submitLabel,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  submitLabel: string;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form className="form-stack" onSubmit={onSubmit}>
        {children}
        <div className="form-actions">
          <ActionButton kind="secondary" onClick={onClose}>
            Annuler
          </ActionButton>
          <ActionButton type="submit">{submitLabel}</ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function LandingPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  return <ScrollLanding onNavigate={onNavigate} />;
}

function Sidebar({
  page,
  profile,
  photo,
  badges,
  onNavigate,
  onLeave,
}: {
  page: PageId;
  profile: { name: string; field: string };
  photo: string | undefined;
  badges: Partial<Record<PageId, number>>;
  onNavigate: (page: PageId) => void;
  onLeave: () => void;
  prefs?: Prefs;
}) {
  const { language } = useLanguage();
  return (
    <aside className="sidebar">
      <a className="brand" href="#/accueil" onClick={(event) => { event.preventDefault(); onNavigate("accueil"); }}>
        <span className="brand-mark"><SiteLogo /></span>
        <span>Student World AI</span>
      </a>
      <div className="sidebar-caption">{t("studentSpace", language)}</div>
      <nav className="main-nav" aria-label={t("primaryNavigation", language)}>
        {navigation.map((group) => (
          <div className="nav-group" key={group.title}>
            <p className="nav-group-title">{t(group.title, language)}</p>
            <div className="nav-group-list">
              {group.items.map((item) => (
                <button
                  key={item.id}
                  className={`nav-link ${page === item.id ? "is-active" : ""}`}
                  type="button"
                  aria-current={page === item.id ? "page" : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon>{item.icon}</Icon>
                  <span>{t(item.label, language)}</span>
                  {(badges[item.id] ?? 0) > 0 && <b className="nav-badge">{badges[item.id]}</b>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-profile">
        <Avatar name={profile.name} photo={photo} />
        <span className="sidebar-profile-text">
          <strong>{profile.name}</strong>
          <small>{profile.field}</small>
        </span>
        <button className="icon-button" type="button" aria-label={t("logout", language)} onClick={onLeave}><Sym>logout</Sym></button>
      </div>
    </aside>
  );
}

function Dashboard({
  data,
  profile,
  onNavigate,
}: {
  data: AppData;
  profile: StudentProfile;
  onNavigate: (page: PageId) => void;
}) {
  const deadlines = data.applications
    .filter((application) => application.deadline && application.status !== "Refusée" && application.status !== "Acceptée")
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 3);
  const studySchedule = data.studySchedule ?? [];
  const studyCourses = data.studyCourses ?? [];
  const studyReviewItems = studySchedule.filter((s) => s.mastery !== "maitrise" || s.kind === "Contrôle" || s.kind === "Examen").slice(0, 3);

  return (
    <>
      <PageHeading
        title={
          <div className="professional-greeting">
            Bonjour {profile.name.split(" ")[0]} 
            <span className="greeting-symbol" aria-hidden="true"><Sym>auto_awesome</Sym></span>
          </div>
        }
        description="Voici où tu en es. Chaque petit pas compte."
        action={<span className="date-chip">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date())}</span>}
      />
      <section className="welcome-banner">
        <div>
          <span className="banner-kicker">Ton espace, ton rythme</span>
          <h2>Fais avancer tes projets, une étape à la fois.</h2>
          <p>Retrouve ici tes dossiers, tes révisions et les étudiants prêts à s’entraider.</p>
        </div>
        <button className="banner-button" type="button" onClick={() => onNavigate("suivi-etudes")}>
          Suivi d’études & QCM <span aria-hidden="true">→</span>
        </button>
        <span className="banner-sun" aria-hidden="true"><Sym>wb_sunny</Sym></span>
      </section>
      <section className="stats-grid" aria-label="Résumé de ton activité">
        <StatCard label="Mes candidatures" value={data.applications.length} icon="▤" detail="dossiers suivis" />
        <StatCard label="Dates à venir" value={deadlines.length} icon="▦" detail="prochaines échéances" />
        <StatCard label="Sujets à réviser" value={studySchedule.filter((s) => s.mastery !== "maitrise").length} icon="psychology" detail={`${studyCourses.length} cours interactif(s)`} />
        <StatCard label="Demandes d’entraide" value={data.aidRequests.length} icon="♡" detail="dans la communauté" />
      </section>
      <div className="dashboard-grid">
        <section className="card">
          <div className="section-title-row">
            <div><p className="eyebrow">À ne pas manquer</p><h2>Prochaines échéances</h2></div>
            <button type="button" className="text-button" onClick={() => onNavigate("calendrier")}>Voir le calendrier →</button>
          </div>
          {deadlines.length ? (
            <div className="deadline-list">
              {deadlines.map((application) => (
                <div className="deadline-row" key={application.id}>
                  <span className="date-tile"><strong>{new Date(`${application.deadline}T12:00:00`).getDate()}</strong><small>{new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(`${application.deadline}T12:00:00`))}</small></span>
                  <span className="deadline-copy"><strong>{application.title}</strong><small>{application.organization}</small></span>
                  <span className="status-pill">{application.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon="▦" title="Ton agenda est libre pour le moment" description="Ajoute une candidature ou une date importante pour la retrouver ici." action={<ActionButton kind="secondary" onClick={() => onNavigate("suivi-candidatures")}>Ajouter une candidature</ActionButton>} />
          )}
        </section>
        <section className="card">
          <div className="section-title-row">
            <div><p className="eyebrow">Programme & révisions</p><h2>Suivi d’études de la semaine</h2></div>
            <button type="button" className="text-button" onClick={() => onNavigate("suivi-etudes")}>Ouvrir le suivi →</button>
          </div>
          {studyReviewItems.length ? (
            <div className="deadline-list">
              {studyReviewItems.map((item) => (
                <div className="deadline-row" key={item.id}>
                  <span className="date-tile"><Sym>{item.mastery === "non-compris" ? "warning" : "menu_book"}</Sym></span>
                  <span className="deadline-copy"><strong>{item.topic}</strong><small>{item.subject} · {item.kind} · {item.dayOrDate || "Cette semaine"}</small></span>
                  <span className={`study-mastery-badge is-${item.mastery}`}>{item.mastery === "non-compris" ? "Pas compris" : item.mastery === "a-reviser" ? "À réviser" : "Maîtrisé"}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon="psychology" title="Dépose ton programme de la semaine" description="Importe ton emploi du temps ou tes cours pour générer des résumés, graphes et QCM interactifs." action={<ActionButton kind="secondary" onClick={() => onNavigate("suivi-etudes")}>Démarrer mes révisions</ActionButton>} />
          )}
        </section>
        <section className="card momentum-card">
          <p className="eyebrow">Pour toi</p>
          <h2>Un bon réseau commence par une question.</h2>
          <p>Besoin d’un conseil pour préparer un examen, comprendre un cours ou trouver une ressource ? La communauté peut t’aider.</p>
          <ActionButton kind="secondary" onClick={() => onNavigate("communaute")}>Voir l’entraide <span aria-hidden="true">→</span></ActionButton>
          <div className="momentum-art" aria-hidden="true"><Sym>add</Sym><Sym>auto_awesome</Sym><Sym>circle</Sym></div>
        </section>
      </div>
    </>
  );
}

function StatCard({ label, value, icon, detail }: { label: string; value: number; icon: string; detail: string }) {
  return (
    <article className="stat-card">
      <span className="stat-icon"><Icon>{icon}</Icon></span>
      <span className="stat-label">{label}</span>
      <strong className="stat-value"><CountUp value={value} /></strong>
      <span className="stat-detail">{detail}</span>
    </article>
  );
}

function OpportunitiesPage({
  data,
  ownerId,
  updateData,
  notify,
  onOpenOpportunity,
}: {
  data: AppData;
  ownerId: string;
  updateData: UpdateData;
  notify: (message: string) => void;
  onOpenOpportunity: (opportunity: VerifiedOpportunity) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("Tous");
  const proposals = data.opportunityProposals.filter((item) =>
    `${item.title} ${item.organizer} ${item.country} ${item.field}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")),
  );
  const verified = data.verifiedOpportunities.filter((item) =>
    (kind === "Tous" || (item.kind ?? "Opportunité") === kind) &&
    `${item.title} ${item.organizer} ${item.country} ${item.field}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")),
  );

  function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const officialUrl = safeHttpUrl(String(form.get("officialUrl") ?? ""));
    if (!officialUrl) {
      notify("Indique un lien officiel valide commençant par http:// ou https://.");
      return;
    }
    const proposal: OpportunityProposal = {
      id: makeId(),
      ownerId,
      title: String(form.get("title") ?? "").trim(),
      organizer: String(form.get("organizer") ?? "").trim(),
      country: String(form.get("country") ?? "").trim(),
      field: String(form.get("field") ?? "Tous domaines"),
      deadline: String(form.get("deadline") ?? ""),
      officialUrl,
      notes: String(form.get("notes") ?? "").trim(),
      submittedAt: localDate(),
      kind: String(form.get("kind") ?? "Autre"),
    };
    updateData((current) => ({ ...current, opportunityProposals: [proposal, ...current.opportunityProposals] }));
    setShowForm(false);
    notify("Ta proposition est enregistrée comme non vérifiée.");
  }

  return (
    <>
      <PageHeading title="Opportunités" description="Bourses, stages, emplois, formations, programmes et concours : tout ce qui peut faire avancer ton parcours." action={<ActionButton onClick={() => setShowForm(true)}>＋ Proposer une offre</ActionButton>} />
      <div className="notice notice-info"><Icon>ⓘ</Icon><span>Les offres publiées doivent être vérifiées et renvoyer vers une source officielle. Aucune bourse fictive n’est affichée.</span></div>
      <section className="card">
        <div className="section-title-row">
          <div><p className="eyebrow">Répertoire</p><h2>Offres vérifiées</h2></div>
          <span className="count-chip">{data.verifiedOpportunities.length} offre{data.verifiedOpportunities.length === 1 ? "" : "s"} vérifiée{data.verifiedOpportunities.length === 1 ? "" : "s"}</span>
        </div>
        <label className="search-field">
          <Icon>search</Icon>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher par nom, pays ou domaine…" aria-label="Rechercher une opportunité" />
        </label>
        <div className="filter-row" role="group" aria-label="Type d’opportunité">{["Tous", "Bourse", "Stage", "Emploi", "Formation", "Concours", "Programme", "Appel à candidatures"].map((k) => <button key={k} type="button" className={`chip-button ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>{k}</button>)}</div>
        {verified.length ? <div className="record-list">{verified.map((item) => <article className="record-card" key={item.id}>
          <span className="record-icon"><Icon>verified</Icon></span><div className="record-details"><h3>{item.title}</h3><p>{item.organizer} · {item.country} · {item.field}</p><small>Échéance : {formatDate(item.deadline)} · Source confirmée</small></div><button className="button button-secondary" type="button" onClick={() => onOpenOpportunity(item)}>Voir le détail →</button>
        </article>)}</div> : <EmptyState icon="◎" title="Le répertoire vérifié est en préparation" description="Aucune offre n’est encore confirmée. Seules les propositions contrôlées depuis une source officielle seront publiées." />}
      </section>
      <section className="card">
        <div className="section-title-row"><div><p className="eyebrow">À contrôler</p><h2>Propositions d’opportunités</h2></div><span className="count-chip">{data.opportunityProposals.length}</span></div>
        {proposals.length ? (
          <div className="record-list">
            {proposals.map((item) => {
              const safeUrl = safeHttpUrl(item.officialUrl);
              return <article className="record-card" key={item.id}>
                <div className="record-main"><span className="record-icon"><Icon>◎</Icon></span><div><h3>{item.title}</h3><p>{item.organizer} · {item.country} · {item.field}</p><small>Échéance : {formatDate(item.deadline)}{safeUrl ? <> · <a href={safeUrl} target="_blank" rel="noreferrer">Source officielle ↗</a></> : null}</small></div></div>
                <span className="status-pill status-review">À vérifier</span>
              </article>;
            })}
          </div>
        ) : (
          <EmptyState icon="＋" title="Aucune proposition pour l’instant" description="Si tu connais une offre, partage son organisateur, ses conditions et son lien officiel." action={<ActionButton kind="secondary" onClick={() => setShowForm(true)}>Proposer une opportunité</ActionButton>} />
        )}
      </section>
      {(kind === "Tous" || kind === "Concours") && <ContestsPage data={data} updateData={updateData} notify={notify} embedded />}
      {showForm && <ModalForm title="Proposer une opportunité" onClose={() => setShowForm(false)} onSubmit={submitProposal} submitLabel="Envoyer pour vérification">
        <p className="form-intro">Ta proposition restera « à vérifier » et ne sera pas présentée comme une offre confirmée.</p>
        <Field label="Nom de l’offre"><input name="title" required maxLength={100} /></Field>
        <Field label="Organisateur"><input name="organizer" required maxLength={100} /></Field>
        <Field label="Type"><select name="kind" defaultValue="Bourse">{["Bourse", "Stage", "Emploi", "Formation", "Concours", "Programme", "Appel à candidatures"].map((k) => <option key={k}>{k}</option>)}</select></Field>
        <div className="form-grid">
          <Field label="Pays"><input name="country" required maxLength={60} /></Field>
          <Field label="Domaine"><select name="field" defaultValue="Tous domaines"><option>Tous domaines</option>{fields.map((field) => <option key={field}>{field}</option>)}</select></Field>
        </div>
        <div className="form-grid">
          <Field label="Date limite"><input name="deadline" type="date" /></Field>
          <Field label="Lien officiel"><input name="officialUrl" type="url" required placeholder="https://…" /></Field>
        </div>
        <Field label="Conditions ou remarques"><textarea name="notes" rows={3} maxLength={500} /></Field>
      </ModalForm>}
    </>
  );
}

function ContestsPage({
  data,
  updateData,
  notify,
  embedded = false,
}: {
  embedded?: boolean;
  data: AppData;
  updateData: UpdateData;
  notify: (message: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);

  function addContest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item: Contest = {
      id: makeId(),
      title: String(form.get("title") ?? "").trim(),
      organizer: String(form.get("organizer") ?? "").trim(),
      date: String(form.get("date") ?? ""),
      officialUrl: String(form.get("officialUrl") ?? "").trim(),
      field: String(form.get("field") ?? "Tous domaines"),
    };
    updateData((current) => ({ ...current, contests: [item, ...current.contests] }));
    setShowForm(false);
    notify("Concours ajouté à ton calendrier.");
  }

  return (
    <>
      {!embedded && <PageHeading title="Concours & compétitions" description={pageCopy.concours.description} action={<ActionButton onClick={() => setShowForm(true)}>＋ Ajouter un concours</ActionButton>} />}
      <div className="notice notice-info"><Icon>ⓘ</Icon><span>Ajoute uniquement des événements dont tu peux vérifier l’organisateur et la source officielle.</span></div>
      <section className="card">
        <div className="section-title-row"><div><p className="eyebrow">À venir</p><h2>Les rendez-vous qui t’inspirent</h2></div><span className="count-chip">{data.contests.length} concours</span></div>
        {data.contests.length ? <div className="record-list">
          {[...data.contests].sort((a, b) => a.date.localeCompare(b.date)).map((contest) => {
            const safeUrl = safeHttpUrl(contest.officialUrl);
            return <article className="record-card" key={contest.id}>
              <span className="record-icon icon-warm"><Icon>◇</Icon></span><div className="record-details"><h3>{contest.title}</h3><p>{contest.organizer} · {contest.field}</p><small>{formatDate(contest.date)}{safeUrl ? <> · <a href={safeUrl} target="_blank" rel="noreferrer">Site officiel ↗</a></> : null}</small></div>
            </article>;
          })}
        </div> : <EmptyState icon="◇" title="Aucun concours enregistré" description="Ajoute un concours avec son organisateur, sa date et son lien officiel pour le suivre." action={<ActionButton kind="secondary" onClick={() => setShowForm(true)}>Ajouter un concours</ActionButton>} />}
      </section>
      {showForm && <ModalForm title="Ajouter un concours" onClose={() => setShowForm(false)} onSubmit={addContest} submitLabel="Ajouter au calendrier">
        <Field label="Nom du concours"><input name="title" required maxLength={120} /></Field>
        <Field label="Organisateur"><input name="organizer" required maxLength={100} /></Field>
        <div className="form-grid"><Field label="Date limite ou date de l’événement"><input name="date" type="date" required /></Field><Field label="Domaine"><select name="field" defaultValue="Tous domaines"><option>Tous domaines</option>{fields.map((field) => <option key={field}>{field}</option>)}</select></Field></div>
        <Field label="Lien officiel"><input name="officialUrl" type="url" required placeholder="https://…" /></Field>
      </ModalForm>}
    </>
  );
}

type CalendarItem = { id: string; title: string; date: string; label: string };

function CalendarPage({
  data,
  updateData,
  notify,
}: {
  data: AppData;
  updateData: UpdateData;
  notify: (message: string) => void;
}) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [showForm, setShowForm] = useState(false);
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(month);
  const calendarItems: CalendarItem[] = [
    ...data.applications.filter((item) => item.deadline).map((item) => ({ id: item.id, title: item.title, date: item.deadline, label: "Candidature" })),
    ...data.contests.map((item) => ({ id: item.id, title: item.title, date: item.date, label: "Concours" })),
    ...data.calendarEntries.map((item) => ({ id: item.id, title: item.title, date: item.date, label: "Personnel" })),
    ...(data.studySchedule ?? [])
      .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.dayOrDate))
      .map((item) => ({ id: item.id, title: `${item.subject} : ${item.topic}`, date: item.dayOrDate, label: item.kind })),
  ];
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const offset = (firstDay + 6) % 7;
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [...Array<null>(offset).fill(null), ...Array.from({ length: dayCount }, (_, index) => index + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const today = localDate();

  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item: CalendarEntry = {
      id: makeId(),
      title: String(form.get("title") ?? "").trim(),
      date: String(form.get("date") ?? ""),
      notes: String(form.get("notes") ?? "").trim(),
    };
    updateData((current) => ({ ...current, calendarEntries: [item, ...current.calendarEntries] }));
    setShowForm(false);
    notify("Date ajoutée au calendrier.");
  }

  return (
    <>
      <PageHeading title="Mon calendrier" description={pageCopy.calendrier.description} action={<ActionButton onClick={() => setShowForm(true)}>＋ Ajouter une date</ActionButton>} />
      <section className="card calendar-card">
        <div className="calendar-toolbar">
          <div><p className="eyebrow">Agenda étudiant</p><h2>{monthName}</h2></div>
          <div className="calendar-controls"><button type="button" className="icon-button" aria-label="Mois précédent" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}>←</button><button type="button" className="text-button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Aujourd’hui</button><button type="button" className="icon-button" aria-label="Mois suivant" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}>→</button></div>
        </div>
        <div className="calendar-grid" role="grid" aria-label={`Calendrier de ${monthName}`}>
          {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
          {cells.map((day, index) => {
            const date = day ? `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "";
            const items = calendarItems.filter((item) => item.date === date);
            return <div className={`calendar-cell ${date === today ? "is-today" : ""}`} role="gridcell" key={`${date || "vide"}-${index}`}>
              {day && <><span className="calendar-day">{day}</span>{items.slice(0, 2).map((item) => <span className={`calendar-event ${item.label === "Concours" ? "event-gold" : ""}`} key={`${item.label}-${item.id}`} title={`${item.label} : ${item.title}`}>{item.title}</span>)}{items.length > 2 && <small>+{items.length - 2} autres</small>}</>}
            </div>;
          })}
        </div>
      </section>
      <section className="card">
        <div className="section-title-row"><div><p className="eyebrow">À venir</p><h2>Prochaines dates</h2></div></div>
        {calendarItems.filter((item) => item.date >= today).sort((a, b) => a.date.localeCompare(b.date)).length ? (
          <div className="deadline-list">{calendarItems.filter((item) => item.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8).map((item) => <div className="deadline-row" key={`${item.label}-${item.id}`}><span className="date-tile"><strong>{new Date(`${item.date}T12:00:00`).getDate()}</strong><small>{new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(`${item.date}T12:00:00`))}</small></span><span className="deadline-copy"><strong>{item.title}</strong><small>{item.label}</small></span></div>)}</div>
        ) : <EmptyState icon="▦" title="Aucune date à venir" description="Les dates de tes candidatures et concours apparaîtront automatiquement ici." />}
      </section>
      {showForm && <ModalForm title="Ajouter une date" onClose={() => setShowForm(false)} onSubmit={saveEvent} submitLabel="Enregistrer">
        <Field label="Nom de l’événement"><input name="title" required maxLength={100} /></Field>
        <Field label="Date"><input name="date" type="date" required /></Field>
        <Field label="Notes"><textarea name="notes" rows={3} maxLength={400} /></Field>
      </ModalForm>}
    </>
  );
}

function AssistantPage({
  data,
  updateData,
}: {
  data: AppData;
  updateData: UpdateData;
}) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [assistantFiles, setAssistantFiles] = useState<AssistantAttachment[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [data.assistantMessages.length, sending]);

  async function sendMessage(text = message) {
    const content = text.trim();
    if ((!content && assistantFiles.length === 0) || sending || processingFiles) return;
    const now = new Date().toISOString();
    const userMessage = {
      id: makeId(),
      role: "student" as const,
      text: content || "Analyse les fichiers joints.",
      sentAt: now,
      ...(assistantFiles.length ? { attachments: assistantFiles } : {}),
    };
    const conversation = [
      ...data.assistantMessages,
      userMessage,
    ].slice(-20).map((item) => ({
      role: item.role === "student" ? "user" as const : "assistant" as const,
      content: [item.text, ...(item.attachments ?? []).map((attachment) => `Fichier joint : ${attachment.name}\n${attachment.content}`)].join("\n\n"),
    }));
    updateData((current) => ({
      ...current,
      assistantMessages: [...current.assistantMessages, userMessage],
    }));
    setMessage("");
    setAssistantFiles([]);
    setSending(true);
    setAssistantError("");
    try {
      const result = await askAssistant(conversation);
      updateData((current) => ({
        ...current,
        assistantMessages: [
          ...current.assistantMessages,
          { id: makeId(), role: "system", text: result.reply, sentAt: new Date().toISOString() },
        ],
      }));
    } catch (error) {
      setAssistantError(toUserErrorMessage(error, "fr", "assistant"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="ai-compact-shell">
      <div className="card ai-chat-card">
        <header className="ai-chat-head">
          <span className="ai-mark"><SiteLogo size={34} /></span>
          <div>
            <h2>Assistant IA</h2>
            <p>Aide aux études, résumés et candidatures</p>
          </div>
          {data.assistantMessages.length > 0 && (
            <button
              type="button"
              className="button button-quiet"
              onClick={() => updateData((curr) => ({ ...curr, assistantMessages: [] }))}
            >
              Effacer
            </button>
          )}
        </header>

        <div className="ai-chat-body" aria-live="polite" ref={logRef}>
          {!data.assistantMessages.length ? (
            <div className="ai-empty">
              <span className="ai-mark is-lg"><SiteLogo size={48} /></span>
              <h3>Comment puis-je t’aider ?</h3>
              <p className="muted small">Choisis une suggestion ou écris ta question ci-dessous.</p>
              <div className="ai-starters">
                {[
                  "Planifie mes révisions de la semaine",
                  "Liste les pièces pour une bourse",
                  "Corrige ma lettre de motivation",
                ].map((prompt) => (
                  <button key={prompt} type="button" onClick={() => setMessage(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            data.assistantMessages.map((item) => {
              const isMe = item.role === "student";
              return (
                <div className={`ai-msg ${isMe ? "is-me" : "is-ai"}`} key={item.id}>
                  {!isMe && <span className="ai-msg-avatar"><SiteLogo size={28} /></span>}
                  <div className="ai-msg-col">
                    <div className="ai-bubble">
                      <p>{item.text}</p>
                      {item.attachments?.map((attachment, index) => (
                        <span className="ai-file-tag" key={`${attachment.name}-${index}`}>
                          <Sym>attach_file</Sym> {attachment.name}
                        </span>
                      ))}
                    </div>
                    <small className="ai-msg-meta">{isMe ? "Toi" : "Student World AI"}</small>
                  </div>
                </div>
              );
            })
          )}
          {sending && (
            <div className="ai-msg is-ai">
              <span className="ai-msg-avatar"><SiteLogo size={28} /></span>
              <div className="ai-msg-col">
                <div className="ai-bubble"><p className="muted">Rédaction en cours…</p></div>
              </div>
            </div>
          )}
        </div>

        {assistantError && (
          <div className="ai-error-bar" role="alert">
            <Sym>info</Sym>
            <span>{assistantError}</span>
          </div>
        )}

        {assistantFiles.length > 0 && (
          <div className="ai-pending-files">
            {assistantFiles.map((file, index) => (
              <span className="ai-file-tag" key={`${file.name}-${index}`}>
                <Sym>attach_file</Sym> {file.name}
                <button
                  type="button"
                  onClick={() => setAssistantFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  aria-label={`Retirer ${file.name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <form className="ai-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
          <label className="icon-button ai-attach-btn" title="Joindre TXT, MD, PDF ou DOCX" aria-label="Joindre un fichier">
            <Sym>attach_file</Sym>
            <input
              ref={fileRef}
              className="cache"
              type="file"
              accept=".txt,.md,.pdf,.docx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              multiple
              disabled={processingFiles || sending}
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (!selected.length) return;
                if (assistantFiles.length + selected.length > MAX_ASSISTANT_FILES) {
                  setAssistantError(`Tu peux joindre jusqu’à ${MAX_ASSISTANT_FILES} fichiers à la fois.`);
                  return;
                }
                if (assistantFiles.reduce((size, file) => size + file.size, 0) + selected.reduce((size, file) => size + file.size, 0) > MAX_ASSISTANT_FILES_SIZE) {
                  setAssistantError("La taille totale des fichiers ne peut pas dépasser 10 Mo.");
                  return;
                }
                setProcessingFiles(true);
                setAssistantError("");
                void extractAssistantFiles(selected)
                  .then((newFiles) => {
                    const allFiles = [...assistantFiles, ...newFiles];
                    if (allFiles.reduce((size, file) => size + file.content.length, 0) > MAX_EXTRACTED_TEXT) {
                      throw new Error(`Le texte extrait ne peut pas dépasser ${MAX_EXTRACTED_TEXT.toLocaleString("fr-FR")} caractères.`);
                    }
                    setAssistantFiles(allFiles);
                  })
                  .catch((error: unknown) => setAssistantError(error instanceof Error ? error.message : "Le fichier n’a pas pu être lu."))
                  .finally(() => setProcessingFiles(false));
              }}
            />
          </label>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={1}
            maxLength={4000}
            placeholder={processingFiles ? "Lecture du fichier…" : "Pose ta question…"}
            aria-label="Ta question pour l’assistant"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            type="submit"
            className="ai-send-btn"
            aria-label="Envoyer"
            disabled={(!message.trim() && assistantFiles.length === 0) || sending || processingFiles}
          >
            <Sym>send</Sym>
          </button>
        </form>
      </div>
    </div>
  );
}

const NEW_IDS: PageId[] = ["suivi-etudes", "inscription", "mot-de-passe-oublie", "reinitialisation", "verification-email", "messages", "apprentissage-langues", "lecon-langue", "organisation-profil", "organisation-publier", "organisation-offres", "organisation-statistiques", "organisation-notifications", "organisation-parametres", "admin-utilisateurs", "admin-organisations", "admin-validation", "admin-signalements", "admin-statistiques", "admin-journal", "admin-parametres", "admin-administrateurs", "admin-outils"];
const allPageIds: PageId[] = [...(Object.keys(pageCopy) as PageId[]), ...NEW_IDS];
const AUTH_PAGES: PageId[] = ["connexion", "inscription", "mot-de-passe-oublie", "reinitialisation", "verification-email"];
const ROLE_TITLES: Partial<Record<PageId, string>> = {
  "espace-organisation": "Tableau de bord organisation", "organisation-profil": "Profil de l’organisation", "organisation-publier": "Publier une opportunité", "organisation-offres": "Gestion des offres",
  "candidatures-recues": "Candidatures reçues", "organisation-statistiques": "Statistiques", "organisation-notifications": "Notifications", "organisation-parametres": "Paramètres",
  administration: "Tableau de bord administratif", "admin-utilisateurs": "Utilisateurs", "admin-organisations": "Organisations", "admin-validation": "Validation des publications", "admin-signalements": "Modération et signalements",
  "admin-statistiques": "Rapports et statistiques", "admin-journal": "Journal d’activité", "admin-parametres": "Paramètres d’administration", "admin-administrateurs": "Administrateurs", "admin-outils": "Outils avancés",
};

function routeFromHash(): PageId {
  const route = window.location.hash.replace(/^#\/?/, "").split("/")[0];
  return allPageIds.includes(route as PageId) ? route as PageId : "accueil";
}

function contextFromHash(): string {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/");
  try {
    return decodeURIComponent(parts[1] ?? "");
  } catch {
    return "";
  }
}

function ReportBox({ onSend }: { onSend: (reason: string) => void }) {
  return (
    <details className="card report-box">
      <summary>Signaler cette offre</summary>
      <form className="form-stack" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const f = new FormData(form); onSend(`${String(f.get("reason"))}${String(f.get("detail") ?? "").trim() ? ` — ${String(f.get("detail")).trim()}` : ""}`); form.reset(); }}>
        <Field label="Motif"><select name="reason" defaultValue="Information erronée"><option>Information erronée</option><option>Offre suspecte ou frauduleuse</option><option>Contenu inapproprié</option><option>Autre</option></select></Field>
        <Field label="Précisions (facultatif)"><textarea name="detail" rows={2} maxLength={400} /></Field>
        <div><ActionButton type="submit" kind="secondary">Envoyer le signalement</ActionButton></div>
      </form>
    </details>
  );
}

const REDIRECTS: Partial<Record<PageId, PageId>> = { concours: "opportunites", "groupes-etude": "messages", profil: "parametres", "simulateur-entretien": "assistant-ia" };

function App() {
  const { language } = useLanguage();
  const [shared, setShared] = useState<Shared>(emptyShared);
  const [sharedLoaded, setSharedLoaded] = useState(false);
  const [authUid, setAuthUid] = useState("");
  const skipNextSharedSave = useRef(false);
  const [priv, setPriv] = useState<AppData>(emptyAppData);
  const [privOwner, setPrivOwner] = useState("");
  const [page, setPage] = useState<PageId>(() => routeFromHash());
  const [context, setContext] = useState(() => contextFromHash());
  const [authCtx, setAuthCtx] = useState<AuthCtx>({ email: "" });
  const [storageMessage, setStorageMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [liveAlert, setLiveAlert] = useState<NotificationItem | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const liveAlertTimerRef = useRef<number | null>(null);
  const seenNotifsInitRef = useRef<string>("");
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const startedRef = useRef(false);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let unsubscribeData: (() => void) | undefined;
    try {
      unsubscribe = watchFirebaseUser((user) => {
        if (!active) return;
        unsubscribeData?.();
        unsubscribeData = undefined;
        setAuthUid(user?.uid ?? "");
        setSharedLoaded(false);
        setStorageMessage("");
        setShared(emptyShared);
        if (!user) {
          setSharedLoaded(true);
          return;
        }
        void loadShared().then((loaded) => {
          if (!active) return;
          const account = loaded.accounts.find((item) => item.id === user.uid || item.email === user.email);
          const session = user.emailVerified && account
            ? { accountId: account.id, startedAt: Date.now() }
            : null;
          skipNextSharedSave.current = true;
          setShared({ ...loaded, session });
          setSharedLoaded(true);
          unsubscribeData = watchShared((latest) => {
            if (!active) return;
            const latestAccount = latest.accounts.find((item) => item.id === user.uid || item.email === user.email);
            skipNextSharedSave.current = true;
            setShared({
              ...latest,
              session: user.emailVerified && latestAccount
                ? { accountId: latestAccount.id, startedAt: Date.now() }
                : null,
            });
          }, (error) => {
            if (active) setStorageMessage(toUserErrorMessage(error, language, "sync"));
          });
        }).catch((error: unknown) => {
          if (!active) return;
          setStorageMessage(toUserErrorMessage(error, language, "sync"));
          setSharedLoaded(true);
        });
      });
      const onAuthReady = () => {
        const user = firebaseAuth?.currentUser;
        if (!user || unsubscribeData) return;
        unsubscribeData = watchShared((latest) => {
          if (!active) return;
          const account = latest.accounts.find((item) => item.id === user.uid || item.email === user.email);
          skipNextSharedSave.current = true;
          setShared({
            ...latest,
            session: user.emailVerified && account
              ? { accountId: account.id, startedAt: Date.now() }
              : null,
          });
          setSharedLoaded(true);
          setStorageMessage("");
        }, (error) => {
          if (active) setStorageMessage(toUserErrorMessage(error, language, "sync"));
        });
      };
      window.addEventListener("student-world-ai:auth-ready", onAuthReady);
      const cleanupReadyListener = () => window.removeEventListener("student-world-ai:auth-ready", onAuthReady);
      return () => {
        active = false;
        unsubscribe?.();
        unsubscribeData?.();
        cleanupReadyListener();
      };
    } catch (error) {
      setStorageMessage(toUserErrorMessage(error, language, "sync"));
      setSharedLoaded(true);
    }
    return () => {
      active = false;
      unsubscribe?.();
      unsubscribeData?.();
    };
  }, []);

  useEffect(() => {
    if (!sharedLoaded || !authUid) return;
    if (skipNextSharedSave.current) {
      skipNextSharedSave.current = false;
      return;
    }
    void saveShared(shared).then(() => setStorageMessage("")).catch((error: unknown) => {
      setStorageMessage(toUserErrorMessage(error, language, "sync"));
    });
  }, [shared, sharedLoaded, authUid]);

  const sessionAccount = shared.session ? shared.accounts.find((item) => item.id === shared.session?.accountId) : undefined;
  const account = sessionAccount && sessionAccount.status === "Actif" ? sessionAccount : null;

  useEffect(() => {
    if (!account || account.role !== "student") { setPrivOwner(""); return; }
    if (privOwner === account.id) return;
    const loaded = loadAppData(account.id);
    let next = loaded.data;
    if (!next.profile && account.student) {
      next = { ...next, profile: { name: account.name, email: account.email, university: account.student.university, field: account.student.field, specialty: account.student.specialty, sharePresence: false } };
    }
    setPriv(next);
    setPrivOwner(account.id);
    setStorageMessage(loaded.error ?? "");
  }, [account, privOwner]);

  useEffect(() => {
    if (!account || account.role !== "student" || privOwner !== account.id) return;
    try { saveAppData(account.id, priv); } catch { setStorageMessage("Le navigateur n’a pas pu enregistrer tes modifications localement."); }
  }, [priv, privOwner, account]);

  const data: AppData = { ...priv, opportunityProposals: shared.proposals, verifiedOpportunities: shared.verified };
  const dataRef = useRef(data);
  dataRef.current = data;

  function updateData(update: (current: AppData) => AppData) {
    const prev = dataRef.current;
    const next = update(prev);
    dataRef.current = next;
    setPriv({ ...next, opportunityProposals: [], verifiedOpportunities: [] });
    if (next.opportunityProposals !== prev.opportunityProposals || next.verifiedOpportunities !== prev.verifiedOpportunities) {
      setShared((current) => ({ ...current, proposals: next.opportunityProposals, verified: next.verifiedOpportunities }));
    }
  }

  function navigate(destination: PageId, contextId?: string, replace = false) {
    const wanted = REDIRECTS[destination] ?? destination;
    const target = account && AUTH_PAGES.includes(wanted) ? homePage(account.role) : wanted;
    const suffix = contextId && target === destination ? `/${encodeURIComponent(contextId)}` : "";
    window.history[replace ? "replaceState" : "pushState"](null, "", `#/${target}${suffix}`);
    setPage(target);
    setContext(suffix ? (contextId ?? "") : "");
    recordNavFrequency(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    function syncRoute() { setPage(routeFromHash()); setContext(contextFromHash()); }
    window.addEventListener("hashchange", syncRoute);
    window.addEventListener("popstate", syncRoute);
    return () => { window.removeEventListener("hashchange", syncRoute); window.removeEventListener("popstate", syncRoute); };
  }, []);

  useEffect(() => {
    if (!sharedLoaded) return;
    if (!account) {
      if (!PUBLIC_PAGES.includes(page)) navigate("connexion", undefined, true);
      return;
    }
    if (!startedRef.current) {
      startedRef.current = true;
      if (page === "accueil" && window.location.hash === "") { navigate(homePage(account.role), undefined, true); return; }
    }
    const moved = REDIRECTS[page];
    if (moved) { navigate(moved, undefined, true); return; }
    if (AUTH_PAGES.includes(page) || (!PUBLIC_PAGES.includes(page) && !canAccess(account.role, page))) navigate(homePage(account.role), undefined, true);
  }, [account, page, sharedLoaded]);

  function notify(message: string) {
    setNotice(message);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => { setNotice(""); noticeTimerRef.current = null; }, 3200);
  }

  function triggerLiveNotification(item: NotificationItem) {
    setLiveAlert(item);
    playNotificationSound();
    if (liveAlertTimerRef.current !== null) window.clearTimeout(liveAlertTimerRef.current);
    liveAlertTimerRef.current = window.setTimeout(() => {
      setLiveAlert(null);
      liveAlertTimerRef.current = null;
    }, 6500);
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        const osNotif = new Notification(item.title, {
          body: item.text || "Student World AI",
          tag: item.id,
        });
        osNotif.onclick = () => {
          window.focus();
          navigate(item.page, item.context);
          osNotif.close();
        };
      } catch {
        // Ignore restricted iframe notification error
      }
    }
  }

  const allLiveNotifs = account && sharedLoaded ? buildAccountNotifications(account, shared, data, language) : [];
  const notifReadIds = (() => {
    if (!account || typeof window === "undefined") return [] as string[];
    try { return JSON.parse(window.localStorage.getItem(NOTIF_READ_KEY(account.id)) ?? "[]") as string[]; } catch { return []; }
  })();
  const unreadNotificationsCount = allLiveNotifs.filter((item) => !notifReadIds.includes(item.id)).length;

  useEffect(() => {
    if (!account || !sharedLoaded) return;
    if (seenNotifsInitRef.current !== account.id) {
      let storedSeen: string[] = [];
      try {
        storedSeen = JSON.parse(window.localStorage.getItem(`student-world-ai.seennotif.${account.id}`) ?? "[]") as string[];
      } catch {
        storedSeen = [];
      }
      const nextSeen = new Set<string>([...storedSeen, ...allLiveNotifs.map((n) => n.id)]);
      seenNotifIdsRef.current = nextSeen;
      seenNotifsInitRef.current = account.id;
      try {
        window.localStorage.setItem(`student-world-ai.seennotif.${account.id}`, JSON.stringify(Array.from(nextSeen).slice(-120)));
      } catch { /* ignore */ }
      return;
    }

    const fresh = allLiveNotifs.find((item) => {
      if (seenNotifIdsRef.current.has(item.id)) return false;
      if (item.page === "messages" && page === "messages" && context && item.context === context) return false;
      return true;
    });

    allLiveNotifs.forEach((item) => seenNotifIdsRef.current.add(item.id));
    try {
      window.localStorage.setItem(`student-world-ai.seennotif.${account.id}`, JSON.stringify(Array.from(seenNotifIdsRef.current).slice(-120)));
    } catch { /* ignore */ }

    if (fresh) triggerLiveNotification(fresh);
  }, [account?.id, sharedLoaded, shared.threads, shared.posts, shared.verified, data.studySchedule, data.applications, page, context]);

  function logoutNow() {
    if (account) setShared((current) => addLog({ ...current, session: null }, account.email, "Déconnexion"));
    void logoutFirebase().catch((error: unknown) => {
      setStorageMessage(toUserErrorMessage(error, language, "auth"));
    });
    navigate("accueil");
  }


  const profile = data.profile;

  function startApplication(opportunity: VerifiedOpportunity) {
    const alreadyTracked = data.applications.some(
      (a) => a.title === opportunity.title && a.organization === opportunity.organizer && a.deadline === opportunity.deadline,
    );
    if (!alreadyTracked) {
      const application: Application = {
        id: makeId(),
        title: opportunity.title,
        organization: opportunity.organizer,
        deadline: opportunity.deadline,
        status: "À préparer",
        notes: `Source officielle : ${opportunity.officialUrl}`,
      };
      updateData((current) => ({ ...current, applications: [application, ...current.applications] }));
    }
    if (opportunity.ownerId && account && profile && !shared.received.some((r) => r.offerId === opportunity.id && r.applicantId === account.id)) {
      const received: ReceivedApplication = { id: makeId(), offerId: opportunity.id, offerTitle: opportunity.title, ownerId: opportunity.ownerId, applicantId: account.id, applicantName: profile.name, applicantEmail: profile.email, university: profile.university, field: profile.field, specialty: profile.specialty ?? "", status: "Reçue", submittedAt: new Date().toISOString(), note: "" };
      setShared((current) => addLog({ ...current, received: [received, ...current.received] }, account.email, `Candidature envoyée : ${opportunity.title}`));
    }
    notify(alreadyTracked ? "Cette offre figure déjà dans ton suivi." : "L’offre a été ajoutée à ton suivi de candidatures.");
    navigate("suivi-candidatures");
  }

  function sendReport(offer: VerifiedOpportunity, reason: string) {
    if (!account) return;
    const report: Report = { id: makeId(), targetId: offer.id, targetLabel: offer.title, reason, reporter: account.email, createdAt: new Date().toISOString(), status: "Ouvert", resolution: "" };
    setShared((current) => addLog({ ...current, reports: [report, ...current.reports] }, account.email, `Signalement : ${offer.title}`));
    notify("Merci, ton signalement a été transmis à l’équipe.");
  }

  const pageLoader = <main className="page-loading" role="status"><div className="spinner" aria-hidden="true" /><p>{language === "fr" ? "Chargement…" : "Loading…"}</p></main>;

  if (page === "accueil") return <ErrorBoundary scope="root"><LandingPage onNavigate={navigate} /></ErrorBoundary>;

  if (!account) {
    if (!sharedLoaded && !AUTH_PAGES.includes(page)) {
      return <main className="page-loading" role="status"><div className="spinner" aria-hidden="true" /><p>Chargement de ton espace…</p></main>;
    }
    if (!AUTH_PAGES.includes(page)) return null;
    return (
      <ErrorBoundary scope="root">
        <Suspense fallback={pageLoader}>
          <AuthScreen view={page as AuthView} signupType={page === "inscription" && context === "organisation" ? "organization" : "student"} shared={shared} setShared={(next) => setShared(next)} ctx={authCtx} setCtx={setAuthCtx} onNavigate={navigate} />
        </Suspense>
      </ErrorBoundary>
    );
  }
  if (AUTH_PAGES.includes(page) || REDIRECTS[page] || !canAccess(account.role, page)) return null;

  const sp: SpaceProps = { account, shared, update: setShared, notify, onNavigate: navigate };
  const prefs = prefsOf(account);

  if (account.role !== "student") {
    return (
      <ErrorBoundary scope="root">
        <ThemeProvider>
          <Suspense fallback={pageLoader}>
            <RoleShell account={account} shared={shared} update={setShared} page={page} title={ROLE_TITLES[page] ?? ""} onNavigate={navigate} onLogout={logoutNow}>
              {page === "espace-organisation" && <OrgDashboard {...sp} />}
              {page === "organisation-profil" && <OrgProfile {...sp} />}
              {page === "organisation-publier" && <OrgPublish {...sp} />}
              {page === "organisation-offres" && <OrgOffers {...sp} />}
              {page === "candidatures-recues" && <OrgApplications {...sp} />}
              {page === "organisation-statistiques" && <OrgStats {...sp} />}
              {page === "organisation-notifications" && <OrgNotifications {...sp} />}
              {(page === "organisation-parametres" || page === "admin-parametres") && <SettingsHub {...sp} />}
              {page === "messages" && <ChatPage {...sp} context={context} />}
              {page === "administration" && <AdminDashboard {...sp} />}
              {page === "admin-utilisateurs" && <AdminUsers {...sp} />}
              {page === "admin-organisations" && <AdminOrgs {...sp} />}
              {page === "admin-validation" && <AdminValidation {...sp} />}
              {page === "admin-signalements" && <AdminReports {...sp} />}
              {page === "admin-statistiques" && <AdminStats {...sp} />}
              {page === "admin-journal" && <AdminLog {...sp} />}
              {page === "admin-administrateurs" && <SuperAdmins {...sp} />}
              {page === "admin-outils" && <SuperTools {...sp} />}
            </RoleShell>
            {liveAlert && (
              <div className="notif-live-toast" role="status" aria-live="polite">
                <span className="notif-live-icon"><Sym>{liveAlert.icon}</Sym></span>
                <button type="button" className="notif-live-body" onClick={() => { const t = liveAlert; setLiveAlert(null); navigate(t.page, t.context); }}>
                  <strong>{liveAlert.title}</strong>
                  <small>{liveAlert.text}</small>
                </button>
                <button type="button" className="notif-live-close" aria-label={language === "fr" ? "Fermer" : "Dismiss"} onClick={() => setLiveAlert(null)}>×</button>
              </div>
            )}
            {notice && <div className="toast" role="status">{notice}</div>}
          </Suspense>
        </ThemeProvider>
      </ErrorBoundary>
    );
  }

  if (!profile) return null;
  const titleKey = pageTitleKeys[page];
  const copyTitle = titleKey ? t(titleKey, language) : ROLE_TITLES[page] ?? "";
  const selectedOffer = data.verifiedOpportunities.find((item) => item.id === context) ?? null;
  const applications = data.applications.length;

  return (
    <ErrorBoundary scope="root">
      <ThemeProvider>
        <div className={`app-shell ${prefs.theme === "sombre" ? "theme-dark" : ""} ${prefs.reduceMotion ? "reduce-motion" : ""} text-size-${prefs.textSize ?? "normal"}`}>
            <Sidebar page={page} profile={{ name: account.name, field: profile.field }} photo={account.photo} badges={{ messages: unreadCount(shared, account.id), notifications: unreadNotificationsCount }} prefs={prefs} onNavigate={navigate} onLeave={logoutNow} />
            <div className="app-main">
              <header className="app-topbar">
                <div className="mobile-brand"><span className="brand-mark"><SiteLogo size={28} /></span><strong>Student World AI</strong></div>
                <span className="topbar-context">{copyTitle}</span>
                <Suspense fallback={null}>
                  <PeopleSearch me={account} shared={shared} update={setShared} onNavigate={navigate} />
                </Suspense>
                <div className="topbar-actions">
                  <button type="button" className="topbar-user" onClick={() => navigate("parametres")} aria-label={t("openSettings", language)}>
                    <span>{account.name}</span>
                    <Avatar name={account.name} photo={account.photo} size={32} />
                  </button>
                  <button type="button" className="icon-button topbar-logout" onClick={logoutNow} aria-label="Se déconnecter" title="Se déconnecter">
                    <Icon>logout</Icon>
                  </button>
                </div>
              </header>
              <main className="page-content" key={`${page}-${context}`}>
                {storageMessage && <div className="notice notice-warning" role="alert"><Icon>ⓘ</Icon><span>{storageMessage}</span></div>}
                <ErrorBoundary scope="page" resetKey={`${page}-${context}`}>
                  <Suspense fallback={pageLoader}>
                    {page === "tableau-de-bord" && <Dashboard data={data} profile={profile} onNavigate={navigate} />}
                    {page === "opportunites" && <OpportunitiesPage data={data} ownerId={account.id} updateData={updateData} notify={notify} onOpenOpportunity={(item) => navigate("detail-offre", item.id)} />}
                    {page === "detail-offre" && <><OpportunityDetailPage opportunity={selectedOffer} onBack={() => navigate("opportunites")} onApply={startApplication} />{selectedOffer && <ReportBox onSend={(reason) => sendReport(selectedOffer, reason)} />}</>}
                    {page === "suivi-candidatures" && <ApplicationsBoard data={data} updateData={updateData} notify={notify} />}
                    {page === "calendrier" && <CalendarPage data={data} updateData={updateData} notify={notify} />}
                    {page === "suivi-etudes" && <StudyHub account={account} shared={shared} data={data} updateData={updateData} notify={notify} onNavigate={navigate} context={context} />}
                    {page === "bibliotheque" && <LibraryHub {...sp} />}
                    {page === "espace-travail" && <WorkspaceHub {...sp} context={context} />}
                    {page === "assistant-ia" && <AssistantPage data={data} updateData={updateData} />}
                    {page === "communaute" && <HelpHub {...sp} />}

                    {page === "apprentissage-langues" && <LangueHub ownerId={account.id} data={data} updateData={updateData} navigate={(target, ctx) => navigate(target as PageId, ctx)} />}
                    {page === "lecon-langue" && <LearningPage ownerId={account.id} lessonId={context} audioRate={prefs.audioRate ?? 0.95} data={data} updateData={updateData} navigate={(target, ctx) => navigate(target as PageId, ctx)} />}

                    {page === "messages" && <ChatPage {...sp} context={context} />}
                    {page === "progression" && <ProgressionPage account={account} shared={shared} applications={applications} notify={notify} />}
                    {page === "notifications" && (
                      <StudentNotifications
                        account={account}
                        shared={shared}
                        data={data}
                        onNavigate={navigate}
                        onTestAlert={() => triggerLiveNotification({
                          id: `test-${Date.now()}`,
                          at: new Date().toISOString(),
                          icon: "notifications_active",
                          title: language === "fr" ? "Notification en direct activée" : "Live notification active",
                          text: language === "fr" ? "Messages, révisions et offres apparaissent ici instantanément." : "Messages, study reminders and offers alert here instantly.",
                          page: "notifications",
                        })}
                      />
                    )}
                    {page === "parametres" && <SettingsHub {...sp} onProfileSaved={(name, university, field, specialty) => updateData((current) => ({ ...current, profile: current.profile ? { ...current.profile, name, university, field, specialty } : current.profile }))} />}
                  </Suspense>
                </ErrorBoundary>
                <footer className="app-footer">Student World AI <span>·</span> {t("footerCommunity", language)}</footer>
              </main>
            </div>
            <Suspense fallback={null}>
              <MobileBottomNav
                page={page}
                allItems={navigation.flatMap((g) => g.items)}
                frequencies={getNavFrequencies()}
                navOrder={prefs.navOrder ?? "frequent"}
                pinnedIds={prefs.mobileNav ?? []}
                unreadMessages={unreadCount(shared, account.id)}
                onNavigate={navigate}
                onLogout={logoutNow}
              />
            </Suspense>
            {page === "progression" && (
              <Suspense fallback={null}>
                <AdvancementToasts account={account} shared={shared} applications={applications} enabled={prefs.achievementToasts} />
              </Suspense>
            )}
            {liveAlert && (
              <div className="notif-live-toast" role="status" aria-live="polite">
                <span className="notif-live-icon"><Sym>{liveAlert.icon}</Sym></span>
                <button type="button" className="notif-live-body" onClick={() => { const t = liveAlert; setLiveAlert(null); navigate(t.page, t.context); }}>
                  <strong>{liveAlert.title}</strong>
                  <small>{liveAlert.text}</small>
                </button>
                <button type="button" className="notif-live-close" aria-label={language === "fr" ? "Fermer" : "Dismiss"} onClick={() => setLiveAlert(null)}>×</button>
              </div>
            )}
            {notice && <div className="toast" role="status">{notice}</div>}
        </div>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
