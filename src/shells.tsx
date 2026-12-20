import type { ReactNode } from "react";
import type { Session } from "./auth";
import type { PageId } from "./types";
import type { Environment } from "./routes";

export type NavGroup = { title: string; items: { id: PageId; label: string; icon: string }[] };

export const studentNav: NavGroup[] = [
  { title: "Étudier", items: [
    { id: "tableau-de-bord", label: "Tableau de bord", icon: "dashboard" },
    { id: "opportunites", label: "Opportunités", icon: "work_outline" },
    { id: "suivi-candidatures", label: "Suivi des candidatures", icon: "assignment" },
    { id: "concours", label: "Concours", icon: "emoji_events" },
    { id: "calendrier", label: "Calendrier", icon: "calendar_month" },
    { id: "bibliotheque", label: "Bibliothèque", icon: "auto_stories" },
    { id: "espace-travail", label: "Espace de travail", icon: "edit_note" },
    { id: "assistant-ia", label: "Assistant IA", icon: "smart_toy" },
    { id: "simulateur-entretien", label: "Simulateur d’entretien", icon: "record_voice_over" },
  ] },
  { title: "Communauté", items: [
    { id: "communaute", label: "Entraide", icon: "volunteer_activism" },
    { id: "groupes-etude", label: "Groupes d’étude", icon: "groups" },
    { id: "progression", label: "Progression", icon: "military_tech" },
    { id: "notifications", label: "Notifications", icon: "notifications" },
  ] },
  { title: "Mon compte", items: [
    { id: "profil", label: "Mon profil", icon: "person" },
    { id: "parametres", label: "Paramètres", icon: "settings" },
  ] },
];

export const organizationNav: NavGroup[] = [
  { title: "Recrutement", items: [
    { id: "organisation-tableau", label: "Tableau de bord", icon: "space_dashboard" },
    { id: "candidatures-recues", label: "Candidatures reçues", icon: "move_to_inbox" },
  ] },
  { title: "Organisation", items: [{ id: "espace-organisation", label: "Profil de l’organisation", icon: "business" }] },
];

export const adminNav: NavGroup[] = [
  { title: "Supervision", items: [{ id: "administration", label: "Administration", icon: "admin_panel_settings" }] },
];

const labels: Record<Environment, string> = { public: "", auth: "", student: "Espace étudiant", organization: "Espace organisation", admin: "Administration" };

export function Glyph({ name }: { name: string }) {
  return <span className="glyph material-symbols-outlined" aria-hidden="true">{name}</span>;
}

/** Layout commun des trois environnements connectés ; chacun a sa navigation et sa classe visuelle. */
export function AppShell({ env, groups, page, session, title, dark, onNavigate, onLogout, children }: {
  env: Exclude<Environment, "public" | "auth">; groups: NavGroup[]; page: PageId; session: Session; title: string; dark: boolean;
  onNavigate: (page: PageId) => void; onLogout: () => void; children: ReactNode;
}) {
  const roleLabel = session.role === "super_admin" ? "Super administrateur" : labels[env];
  return (
    <div className={`app-shell env-${env} ${dark ? "theme-dark" : ""}`}>
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <aside className="sidebar">
        <a className="brand" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}>
          <span className="brand-mark"><Glyph name="auto_awesome" /></span><span>Student World AI</span>
        </a>
        <div className="sidebar-caption">{roleLabel}</div>
        <nav className="main-nav" aria-label={`Navigation — ${roleLabel}`}>
          {groups.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-group-title">{group.title}</p>
              <div className="nav-group-list">
                {group.items.map((item) => (
                  <button key={item.id} className={`nav-link ${page === item.id ? "is-active" : ""}`} type="button" aria-current={page === item.id ? "page" : undefined} onClick={() => onNavigate(item.id)}>
                    <Glyph name={item.icon} /><span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-profile">
          <span className="avatar">{session.name.slice(0, 1).toUpperCase()}</span>
          <span className="sidebar-profile-text"><strong>{session.name}</strong><small>{roleLabel}</small></span>
          <button className="icon-button" type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={onLogout}><Glyph name="logout" /></button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="mobile-brand"><span className="brand-mark"><Glyph name="auto_awesome" /></span><strong>Student World AI</strong></div>
          <span className="topbar-context">{title}</span>
          <div className="topbar-user"><span>{session.name}</span><button className="icon-button topbar-logout" type="button" aria-label="Se déconnecter" onClick={onLogout}><Glyph name="logout" /></button></div>
        </header>
        <main className="page-content" id="contenu" tabIndex={-1}>{children}<footer className="app-footer">Student World AI <span>·</span> Une communauté qui avance ensemble.</footer></main>
      </div>
    </div>
  );
}
