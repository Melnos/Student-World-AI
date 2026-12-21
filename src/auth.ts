export type Role = "student" | "organization" | "admin" | "super_admin";
export type SignupRole = "student" | "organization";

export type Session = {
  userId: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
  mode: "server" | "local-demo";
};

export function homeFor(role: Role): "tableau-de-bord" | "organisation-tableau" | "administration" {
  if (role === "student") return "tableau-de-bord";
  if (role === "organization") return "organisation-tableau";
  return "administration";
}
