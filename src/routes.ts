import type { PageId } from "./types";
import type { Role } from "./auth";

export type Environment = "public" | "auth" | "student" | "organization" | "admin";
export type RouteRule = { env: Environment; roles?: Role[] };

const student: RouteRule = { env: "student", roles: ["student"] };
const org: RouteRule = { env: "organization", roles: ["organization"] };
const admin: RouteRule = { env: "admin", roles: ["admin", "super_admin"] };
const auth: RouteRule = { env: "auth" };

/** Table unique des routes : environnement + rôles autorisés (le serveur doit refaire ce contrôle). */
export const routeRules: Partial<Record<PageId, RouteRule>> = {
  accueil: { env: "public" },
  connexion: auth, inscription: auth, "mot-de-passe-oublie": auth, reinitialisation: auth, "verification-email": auth,
  "tableau-de-bord": student, opportunites: student, "detail-offre": student, "suivi-candidatures": student,
  calendrier: student, "suivi-etudes": student, bibliotheque: student, "espace-travail": student, "assistant-ia": student, "simulateur-entretien": student,
  communaute: student, messages: student, progression: student, notifications: student, profil: student, parametres: student, "apprentissage-langues": student,
  "organisation-tableau": org, "espace-organisation": org, "candidatures-recues": org,
  administration: admin,
};

export const allPageIds = Object.keys(routeRules) as PageId[];

export function canAccess(page: PageId, role: Role | null): boolean {
  const rule = routeRules[page];
  if (!rule) return false;
  if (!rule.roles) return true;
  return role !== null && rule.roles.includes(role);
}
