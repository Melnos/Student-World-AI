import type { ReactNode } from "react";
import { prefsOf, unreadCount } from "./accounts";
import type { Account, Shared } from "./accounts";
import PeopleSearch from "./People";
import type { PageId } from "./types";
import { Avatar, Badge, Sym } from "./ui";

type Group = { title: string; items: { id: PageId; label: string; icon: string }[] };

const ORG_NAV: Group[] = [
  { title: "Organisation", items: [{ id: "espace-organisation", label: "Tableau de bord", icon: "dashboard" }, { id: "organisation-profil", label: "Profil de l’organisation", icon: "business" }] },
  { title: "Recrutement", items: [
    { id: "organisation-publier", label: "Publier une opportunité", icon: "campaign" },
    { id: "organisation-offres", label: "Gestion des offres", icon: "work_outline" },
    { id: "candidatures-recues", label: "Candidatures reçues", icon: "move_to_inbox" },
    { id: "organisation-statistiques", label: "Statistiques", icon: "bar_chart" },
  ] },
  { title: "Compte", items: [{ id: "messages", label: "Messages", icon: "chat" }, { id: "organisation-notifications", label: "Notifications", icon: "notifications" }, { id: "organisation-parametres", label: "Paramètres", icon: "settings" }] },
];
const ADMIN_NAV: Group[] = [
  { title: "Supervision", items: [
    { id: "administration", label: "Tableau de bord", icon: "dashboard" },
    { id: "admin-statistiques", label: "Rapports et statistiques", icon: "bar_chart" },
    { id: "admin-journal", label: "Journal d’activité", icon: "history" },
  ] },
  { title: "Gestion", items: [
    { id: "admin-utilisateurs", label: "Utilisateurs", icon: "group" },
    { id: "admin-organisations", label: "Organisations", icon: "business" },
    { id: "admin-validation", label: "Validation des publications", icon: "fact_check" },
    { id: "admin-signalements", label: "Modération et signalements", icon: "flag" },
  ] },
];
const SUPER_NAV: Group = { title: "Super administration", items: [{ id: "admin-administrateurs", label: "Administrateurs", icon: "admin_panel_settings" }, { id: "admin-outils", label: "Outils avancés", icon: "build" }] };
const ADMIN_ACCOUNT: Group = { title: "Compte", items: [{ id: "messages", label: "Messages", icon: "chat" }, { id: "admin-parametres", label: "Paramètres", icon: "settings" }] };

export default function RoleShell({ account, shared, update, page, title, onNavigate, onLogout, children }: { account: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; page: PageId; title: string; onNavigate: (p: PageId, ctx?: string) => void; onLogout: () => void; children: ReactNode }) {
  const prefs = prefsOf(account);
  const unread = unreadCount(shared, account.id);
  const org = account.role === "organization";
  const groups = org ? ORG_NAV : account.role === "superadmin" ? [...ADMIN_NAV, SUPER_NAV, ADMIN_ACCOUNT] : [...ADMIN_NAV, ADMIN_ACCOUNT];
  const caption = org ? "Espace organisation" : account.role === "superadmin" ? "Super administration" : "Administration";
  return (
    <div className={`app-shell ${prefs.theme === "sombre" ? "theme-dark" : ""} ${prefs.reduceMotion ? "reduce-motion" : ""}`}>
      <aside className="sidebar">
        <a className="brand" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}><span className="brand-mark"><span aria-hidden="true">✳</span></span><span>Student World AI</span></a>
        <div className="sidebar-caption">{caption}</div>
        <nav className="main-nav" aria-label="Navigation principale">
          {groups.map((g) => (
            <div className="nav-group" key={g.title}>
              <p className="nav-group-title">{g.title}</p>
              <div className="nav-group-list">
                {g.items.map((it) => (
                  <button key={it.id} type="button" className={`nav-link ${page === it.id ? "is-active" : ""}`} aria-current={page === it.id ? "page" : undefined} onClick={() => onNavigate(it.id)}><Sym>{it.icon}</Sym><span>{it.label}</span>{it.id === "messages" && unread > 0 && <b className="nav-badge">{unread}</b>}</button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-profile">
          <Avatar name={account.name} photo={account.photo} />
          <span className="sidebar-profile-text"><strong>{account.name}</strong><small>{account.email}</small></span>
          <button className="icon-button" type="button" aria-label="Se déconnecter" onClick={onLogout}>↪</button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="mobile-brand"><span className="brand-mark"><span aria-hidden="true">✳</span></span><strong>Student World AI</strong></div>
          <span className="topbar-context">{title}</span>
          <PeopleSearch me={account} shared={shared} update={update} onNavigate={onNavigate} />
          <div className="topbar-user">
            {org && account.org && <Badge tone={account.org.verification === "Vérifiée" ? "ok" : account.org.verification === "Refusée" ? "bad" : "warn"}>{account.org.verification}</Badge>}
            <span>{account.name}</span>
          </div>
          <button className="icon-button topbar-logout" type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={onLogout}><Sym>logout</Sym></button>
        </header>
        <main className="page-content">{children}<footer className="app-footer">Student World AI <span>·</span> {caption}</footer></main>
      </div>
    </div>
  );
}
