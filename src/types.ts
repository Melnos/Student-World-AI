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
  | "messages"
  | "organisation-tableau"
  | "chat"
  | "apprentissage-langues"
  | "lecon-langue";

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
};
