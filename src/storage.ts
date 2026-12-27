import type { AppData } from "./types";

const keyFor = (accountId: string) => `student-world-ai.data.v2.${accountId}`;

export function migrateAppData(previousAccountId: string, accountId: string): string {
  if (!previousAccountId || previousAccountId === accountId) return "";
  try {
    const previousKey = keyFor(previousAccountId);
    if (window.localStorage.getItem(keyFor(accountId)) || !window.localStorage.getItem(previousKey)) return "";
    const legacy = loadAppData(previousAccountId);
    if (legacy.error) return legacy.error;
    saveAppData(accountId, legacy.data);
    return "";
  } catch {
    return "Les données locales de l’ancien compte n’ont pas pu être transférées.";
  }
}

export const emptyAppData: AppData = {
  profile: null,
  opportunityProposals: [],
  verifiedOpportunities: [],
  applications: [],
  contests: [],
  calendarEntries: [],
  aidRequests: [],
  assistantMessages: [],
  documents: [],
  studyGroups: [],
  workspaceNotes: "",
  organizationProfile: null,
  preferences: {
    deadlineReminders: true,
    emailNotifications: false,
    lowDataMode: false,
    darkMode: false,
  },
  readNotificationIds: [],
  languageLearning: {
    referenceLanguage: "fr",
    progress: [],
  },
  studySchedule: [],
  studyCourses: [],
};

export function loadAppData(accountId: string): { data: AppData; error: string | null } {
  try {
    const raw = window.localStorage.getItem(keyFor(accountId));
    if (!raw) return { data: emptyAppData, error: null };

    const parsed: unknown = JSON.parse(raw);
    if (!isStoredAppData(parsed)) {
      return {
        data: emptyAppData,
        error: "Les données enregistrées sont illisibles. Elles n’ont pas été remplacées.",
      };
    }

    const legacy = parsed as Partial<AppData>;
    return {
      data: {
        ...emptyAppData,
        ...legacy,
        studySchedule: Array.isArray(legacy.studySchedule) ? legacy.studySchedule : [],
        studyCourses: Array.isArray(legacy.studyCourses) ? legacy.studyCourses : [],
        preferences: {
          ...emptyAppData.preferences,
          ...(isRecord(legacy.preferences) ? legacy.preferences : {}),
        },
      },
      error: null,
    };
  } catch {
    return {
      data: emptyAppData,
      error: "Les données locales n’ont pas pu être lues. Vérifiez le stockage de votre navigateur.",
    };
  }
}

export function saveAppData(accountId: string, data: AppData): void {
  const key = keyFor(accountId);
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (!isQuota || !data.studyCourses?.length) throw err;
    // Drop embedded base64 thumbnails before losing any course summary or quiz
    const slimmed: AppData = {
      ...data,
      studyCourses: data.studyCourses.map((course, idx) => {
        if (idx === 0) {
          const { extraPhotos: _extra, ...rest } = course;
          return rest;
        }
        const { photoPreview: _thumb, extraPhotos: _extra, ...rest } = course;
        return rest;
      }),
    };
    window.localStorage.setItem(key, JSON.stringify(slimmed));
  }
}

function isStoredAppData(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const arrays = [
    "opportunityProposals",
    "applications",
    "contests",
    "calendarEntries",
    "aidRequests",
    "assistantMessages",
  ];

  if (!arrays.every((key) => Array.isArray(record[key]))) return false;
  const optionalArrays = [
    "verifiedOpportunities",
    "documents",
    "studyGroups",
    "readNotificationIds",
    "studySchedule",
    "studyCourses",
  ];
  if (optionalArrays.some((key) => record[key] !== undefined && !Array.isArray(record[key]))) return false;
  if (record.workspaceNotes !== undefined && typeof record.workspaceNotes !== "string") return false;
  if (record.preferences !== undefined && !isRecord(record.preferences)) return false;
  if (record.profile === null) return true;

  if (!isRecord(record.profile)) return false;
  const profile = record.profile as Record<string, unknown>;
  return (
    typeof profile.name === "string" &&
    typeof profile.email === "string" &&
    typeof profile.university === "string" &&
    typeof profile.field === "string" &&
    typeof profile.sharePresence === "boolean"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
