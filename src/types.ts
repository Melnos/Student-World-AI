export type LegacyPageId =
  | "accueil"
  | "connexion"
  | "tableau-de-bord"
  | "opportunites"
  | "detail-offre"
  | "suivi-candidatures"
  | "concours"
  | "calendrier"
  | "bibliotheque"
  | "espace-travail"
  | "assistant-ia"
  | "simulateur-entretien"
  | "communaute"
  | "groupes-etude"
  | "progression"
  | "notifications"
  | "profil"
  | "parametres"
  | "espace-organisation"
  | "candidatures-recues"
  | "administration";

export type NewPageId =
  | "inscription"
  | "mot-de-passe-oublie"
  | "reinitialisation"
  | "verification-email"
  | "messages"
  | "organisation-profil"
  | "organisation-publier"
  | "organisation-offres"
  | "organisation-statistiques"
  | "organisation-notifications"
  | "organisation-parametres"
  | "admin-utilisateurs"
  | "admin-organisations"
  | "admin-validation"
  | "admin-signalements"
  | "admin-statistiques"
  | "admin-journal"
  | "admin-parametres"
  | "admin-administrateurs"
  | "admin-outils"
  | "organisation-tableau"
  | "chat"
  | "apprentissage-langues"
  | "lecon-langue"
  | "suivi-etudes";

export type StudyMastery = "non-compris" | "a-reviser" | "en-cours" | "maitrise";

export type StudyScheduleItem = {
  id: string;
  subject: string;
  topic: string;
  dayOrDate: string;
  kind: "Cours" | "Contrôle" | "Examen" | "TD / TP" | "Révision";
  mastery: StudyMastery;
  reminderEnabled: boolean;
  notes?: string;
  createdAt: string;
};

export type StudyTableData = {
  title: string;
  headers: string[];
  rows: string[][];
};

export type StudyGraphNode = {
  id: string;
  label: string;
  summary: string;
  formula?: string;
  group?: string;
};

export type StudyGraphEdge = {
  from: string;
  to: string;
  relation: string;
};

export type StudyQuizQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type StudyFlashcard = {
  id: string;
  front: string;
  back: string;
};

export type StudyLabParameter = {
  name: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  effect: string;
};

export type StudyLabStage = {
  title: string;
  description: string;
  equationOrRule: string;
};

export type StudyCourseKit = {
  summary: string;
  keyTakeaways: string[];
  tables: StudyTableData[];
  graph: {
    title: string;
    nodes: StudyGraphNode[];
    edges: StudyGraphEdge[];
  };
  interactiveLab: {
    title: string;
    subtitle: string;
    stages: StudyLabStage[];
    parameter?: StudyLabParameter;
  };
  flashcards: StudyFlashcard[];
  quiz: StudyQuizQuestion[];
};

export type StudyCourseSource = {
  id: string;
  name: string;
  kind: "upload" | "library" | "photo" | "note";
};

export type StudyCourse = {
  id: string;
  title: string;
  subject: string;
  sourceKind: "upload" | "library" | "text" | "photo";
  sourceName?: string;
  photoPreview?: string;
  extraPhotos?: string[];
  sources?: StudyCourseSource[];
  instructions?: string;
  libraryItemId?: string;
  excerpt: string;
  mastery: StudyMastery;
  lastScore?: { correct: number; total: number; at: string };
  kit?: StudyCourseKit;
  updatedAt: string;
};

export type PageId = LegacyPageId | NewPageId;

export type StudentProfile = {
  name: string;
  email: string;
  university: string;
  field: string;
  specialty?: string;
  sharePresence: boolean;
};

export type OpportunityProposal = {
  id: string;
  title: string;
  organizer: string;
  country: string;
  field: string;
  deadline: string;
  officialUrl: string;
  notes: string;
  submittedAt: string;
  ownerId?: string;
  kind?: string;
};

export type VerifiedOpportunity = OpportunityProposal & {
  verifiedAt: string;
};

export type StudentDocument = {
  id: string;
  name: string;
  size: number;
  folder: string;
  addedAt: string;
};

export type StudyGroup = {
  id: string;
  name: string;
  field: string;
  schedule: string;
  description: string;
  members: number;
  joined: boolean;
};

export type OrganizationProfile = {
  name: string;
  type: string;
  country: string;
  email: string;
  description: string;
};

export type AppPreferences = {
  deadlineReminders: boolean;
  emailNotifications: boolean;
  lowDataMode: boolean;
  darkMode: boolean;
};

export type ApplicationStatus =
  | "À préparer"
  | "En cours"
  | "Envoyée"
  | "Acceptée"
  | "Refusée";

export type Application = {
  id: string;
  title: string;
  organization: string;
  deadline: string;
  status: ApplicationStatus;
  notes: string;
};

export type Contest = {
  id: string;
  title: string;
  organizer: string;
  date: string;
  officialUrl: string;
  field: string;
};

export type CalendarEntry = {
  id: string;
  title: string;
  date: string;
  notes: string;
};

export type AidReply = {
  id: string;
  author: string;
  text: string;
  sentAt: string;
};

export type AidRequest = {
  id: string;
  author: string;
  field: string;
  topic: string;
  title: string;
  details: string;
  createdAt: string;
  replies: AidReply[];
};

export type AssistantMessage = {
  id: string;
  role: "student" | "system";
  text: string;
  sentAt: string;
  attachments?: { name: string; content: string }[];
};

export type LanguageProgress = {
  languageCode: string;
  level: string;
  lessonsCompleted: number;
  totalLessons: number;
  lastPracticed: string;
};

export type AppData = {
  profile: StudentProfile | null;
  opportunityProposals: OpportunityProposal[];
  verifiedOpportunities: VerifiedOpportunity[];
  applications: Application[];
  contests: Contest[];
  calendarEntries: CalendarEntry[];
  aidRequests: AidRequest[];
  assistantMessages: AssistantMessage[];
  documents: StudentDocument[];
  studyGroups: StudyGroup[];
  workspaceNotes: string;
  organizationProfile: OrganizationProfile | null;
  preferences: AppPreferences;
  readNotificationIds: string[];
  languageLearning: {
    referenceLanguage: string;
    targetLanguage?: string;
    progress: LanguageProgress[];
  };
  studySchedule?: StudyScheduleItem[];
  studyCourses?: StudyCourse[];
};
