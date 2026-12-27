import type { ReactNode } from "react";
import { prefsOf, unreadCount } from "./accounts";
import type { Account, Shared } from "./accounts";
import MobileBottomNav from "./MobileBottomNav";
import PeopleSearch from "./People";
import type { PageId } from "./types";
import { Avatar, Badge, SiteLogo, Sym } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

type Group = { title: string; items: { id: PageId; label: string; icon: string }[] };

const ORG_NAV: Group[] = [
  { title: "organization", items: [{ id: "espace-organisation", label: "dashboard", icon: "dashboard" }, { id: "organisation-profil", label: "profile", icon: "business" }] },
  { title: "recruitment", items: [
    { id: "organisation-publier", label: "publishOpportunity", icon: "campaign" },
    { id: "organisation-offres", label: "offerManagement", icon: "work_outline" },
    { id: "candidatures-recues", label: "receivedApplications", icon: "move_to_inbox" },
    { id: "organisation-statistiques", label: "statistics", icon: "bar_chart" },
  ] },
  { title: "account", items: [{ id: "messages", label: "messages", icon: "chat" }, { id: "organisation-notifications", label: "notifications", icon: "notifications" }, { id: "organisation-parametres", label: "settingsTitle", icon: "settings" }] },
];
const ADMIN_NAV: Group[] = [
  { title: "supervision", items: [
    { id: "administration", label: "admin", icon: "dashboard" },
    { id: "admin-statistiques", label: "reportsStatistics", icon: "bar_chart" },
    { id: "admin-journal", label: "activityLog", icon: "history" },
  ] },
  { title: "management", items: [
    { id: "admin-utilisateurs", label: "users", icon: "group" },
    { id: "admin-organisations", label: "organizations", icon: "business" },
    { id: "admin-validation", label: "publicationApproval", icon: "fact_check" },
    { id: "admin-signalements", label: "moderationReports", icon: "flag" },
  ] },
];
const SUPER_NAV: Group = { title: "superAdministration", items: [{ id: "admin-administrateurs", label: "administrators", icon: "admin_panel_settings" }, { id: "admin-outils", label: "advancedTools", icon: "build" }] };
const ADMIN_ACCOUNT: Group = { title: "account", items: [{ id: "messages", label: "messages", icon: "chat" }, { id: "admin-parametres", label: "settingsTitle", icon: "settings" }] };
const rolePageTitleKeys: Partial<Record<PageId, string>> = {
  "espace-organisation": "organizationSpace",
  "organisation-profil": "profile",
  "organisation-publier": "publishOpportunity",
  "organisation-offres": "offerManagement",
  "candidatures-recues": "receivedApplications",
  "organisation-statistiques": "statistics",
  "organisation-notifications": "notifications",
  "organisation-parametres": "settingsTitle",
  administration: "admin",
  "admin-statistiques": "reportsStatistics",
  "admin-journal": "activityLog",
  "admin-utilisateurs": "users",
  "admin-organisations": "organizations",
  "admin-validation": "publicationApproval",
  "admin-signalements": "moderationReports",
  "admin-administrateurs": "administrators",
  "admin-outils": "advancedTools",
  "admin-parametres": "settingsTitle",
};

export default function RoleShell({ account, shared, update, page, title, onNavigate, onLogout, children }: { account: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; page: PageId; title: string; onNavigate: (p: PageId, ctx?: string) => void; onLogout: () => void; children: ReactNode }) {
  const { language } = useLanguage();
  const prefs = prefsOf(account);
  const unread = unreadCount(shared, account.id);
  const org = account.role === "organization";
  const groups = org ? ORG_NAV : account.role === "superadmin" ? [...ADMIN_NAV, SUPER_NAV, ADMIN_ACCOUNT] : [...ADMIN_NAV, ADMIN_ACCOUNT];
  const caption = t(org ? "organizationSpace" : account.role === "superadmin" ? "superAdministration" : "admin", language);
  const pageTitle = rolePageTitleKeys[page] ? t(rolePageTitleKeys[page] as string, language) : title;
  const allRoleItems = groups.flatMap((g) => g.items);
  const roleHomeId: PageId = org ? "espace-organisation" : "administration";
  const rolePinned: PageId[] = org
    ? ["organisation-publier", "candidatures-recues", "messages"]
    : ["admin-validation", "admin-utilisateurs", "messages"];
  return (
    <div className={`app-shell role-shell ${prefs.theme === "sombre" ? "theme-dark" : ""} ${prefs.reduceMotion ? "reduce-motion" : ""} text-size-${prefs.textSize ?? "normal"}`}>
      <aside className="sidebar">
        <a className="brand" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}><span className="brand-mark"><SiteLogo size={32} /></span><span>Student World AI</span></a>
        <div className="sidebar-caption">{caption}</div>
        <nav className="main-nav" aria-label={t("primaryNavigation", language)}>
          {groups.map((g) => (
            <div className="nav-group" key={g.title}>
              <p className="nav-group-title">{t(g.title, language)}</p>
              <div className="nav-group-list">
                {g.items.map((it) => (
                  <button key={it.id} type="button" className={`nav-link ${page === it.id ? "is-active" : ""}`} aria-current={page === it.id ? "page" : undefined} onClick={() => onNavigate(it.id)}><Sym>{it.icon}</Sym><span>{t(it.label, language)}</span>{it.id === "messages" && unread > 0 && <b className="nav-badge">{unread}</b>}</button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-profile">
          <Avatar name={account.name} photo={account.photo} />
          <span className="sidebar-profile-text"><strong>{account.name}</strong><small>{account.email}</small></span>
          <button className="icon-button" type="button" aria-label={t("logout", language)} onClick={onLogout}><Sym>logout</Sym></button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="mobile-brand"><span className="brand-mark"><SiteLogo size={28} /></span><strong>Student World AI</strong></div>
          <span className="topbar-context">{pageTitle}</span>
          <PeopleSearch me={account} shared={shared} update={update} onNavigate={onNavigate} />
          <div className="topbar-actions">
            <div className="topbar-user">
              <span>{account.name}</span>
              {org && account.org && <Badge tone={account.org.verification === "Vérifiée" ? "ok" : account.org.verification === "Refusée" ? "bad" : "warn"}>{account.org.verification}</Badge>}
              <Avatar name={account.name} photo={account.photo} size={32} />
            </div>
            <button className="icon-button topbar-logout" type="button" aria-label={t("logout", language)} title={t("logout", language)} onClick={onLogout}><Sym>logout</Sym></button>
          </div>
        </header>
        <main className="page-content">{children}<footer className="app-footer">Student World AI <span>·</span> {t("footerCommunity", language)}</footer></main>
      </div>
      <MobileBottomNav
        page={page}
        allItems={allRoleItems}
        homePageId={roleHomeId}
        frequencies={{}}
        navOrder="custom"
        pinnedIds={rolePinned}
        unreadMessages={unread}
        onNavigate={(target) => onNavigate(target)}
        onLogout={onLogout}
      />
    </div>
  );
}
