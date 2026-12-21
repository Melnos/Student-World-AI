import { useState } from "react";
import type { Session } from "../auth";
import { homeFor } from "../auth";
import { Glyph } from "../shells";
import type { AppData, PageId } from "../types";
import { AdministrationPage } from "./SecondaryPages";

type UpdateData = (update: (current: AppData) => AppData) => void;

function Head({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{text}</p></div></div>;
}

export function AccessDenied({ session, onNavigate }: { session: Session | null; onNavigate: (page: PageId) => void }) {
  return (
    <main className="denied">
      <Glyph name="lock" />
      <h1>Accès réservé</h1>
      <p>Cet espace n’est pas disponible avec ton type de compte. {session ? "Tu vas retrouver ton espace habituel." : "Connecte-toi pour continuer."}</p>
      <button className="button button-primary" type="button" onClick={() => onNavigate(session ? homeFor(session.role) : "connexion")}>{session ? "Retour à mon espace" : "Se connecter"}</button>
    </main>
  );
}

export function OrganizationDashboard({ data, onNavigate }: { data: AppData; onNavigate: (page: PageId) => void }) {
  const org = data.organizationProfile;
  const steps = [
    { done: Boolean(org?.name), title: "Présenter l’organisation", text: "Nom, type, pays et description.", action: () => onNavigate("espace-organisation"), cta: "Compléter le profil" },
    { done: false, title: "Faire vérifier l’organisation", text: "Une validation par l’équipe est requise avant toute publication. Elle nécessite le service de comptes en ligne." },
    { done: false, title: "Publier une première opportunité", text: "Bourse, stage, emploi, formation ou concours — disponible une fois l’organisation vérifiée et le serveur connecté." },
  ];
  return (
    <>
      <Head eyebrow="Espace organisation" title={org?.name ? `Bienvenue, ${org.name}` : "Bienvenue sur ton espace"} text="Pilote tes offres et tes candidatures depuis un espace dédié aux organisations." />
      <section className="org-kpis" aria-label="Indicateurs">
        {[["Offres publiées", "0", "work"], ["Candidatures reçues", "0", "move_to_inbox"], ["Profil complété", `${steps.filter((s) => s.done).length}/${steps.length}`, "task_alt"]].map(([label, value, icon]) => (
          <article className="org-kpi" key={label}><Glyph name={icon ?? ""} /><strong>{value}</strong><span>{label}</span></article>
        ))}
      </section>
      <section className="card">
        <div className="section-title-row"><div><p className="eyebrow">Mise en route</p><h2>Les prochaines étapes</h2></div></div>
        <ol className="checklist">
          {steps.map((step) => (
            <li key={step.title} className={step.done ? "is-done" : ""}>
              <span className="check-dot"><Glyph name={step.done ? "check" : "radio_button_unchecked"} /></span>
              <div><strong>{step.title}</strong><p>{step.text}</p></div>
              {step.action && !step.done && <button className="button button-secondary" type="button" onClick={step.action}>{step.cta}</button>}
            </li>
          ))}
        </ol>
      </section>
      <div className="notice notice-info"><Glyph name="info" /><span>Les statistiques réelles (vues, candidatures, délais de réponse) apparaîtront dès que le backend sera connecté. Aucun chiffre fictif n’est affiché.</span></div>
    </>
  );
}

const adminTabs = [
  { id: "moderation", label: "Modération", icon: "gavel" },
  { id: "utilisateurs", label: "Utilisateurs", icon: "group" },
  { id: "organisations", label: "Organisations", icon: "apartment" },
  { id: "signalements", label: "Signalements", icon: "flag" },
  { id: "rapports", label: "Rapports", icon: "monitoring" },
  { id: "journal", label: "Journal d’activité", icon: "history" },
  { id: "parametres", label: "Paramètres", icon: "tune" },
] as const;

export function AdminConsole({ data, updateData, notify, session }: { data: AppData; updateData: UpdateData; notify: (message: string) => void; session: Session }) {
  const [tab, setTab] = useState<string>("moderation");
  const isSuper = session.role === "super_admin";
  const tabs: readonly { id: string; label: string; icon: string }[] = isSuper ? [...adminTabs, { id: "administrateurs", label: "Administrateurs", icon: "shield_person" }] : adminTabs;
  const needsServer: Record<string, string> = {
    utilisateurs: "La liste des comptes, la suspension et les changements de rôle sont gérés par le serveur.",
    organisations: "La validation des organisations s’appuie sur les profils enregistrés côté serveur.",
    signalements: "Les signalements d’utilisateurs sont centralisés par le serveur.",
    rapports: "Les rapports et statistiques sont calculés à partir de la base de données.",
    journal: "Le journal d’activité doit être écrit par le serveur pour rester infalsifiable.",
    parametres: "Les paramètres de la plateforme sont stockés et contrôlés côté serveur.",
    administrateurs: "Seul le serveur crée, retire ou modifie un administrateur. Le super administrateur est défini dans la configuration sécurisée du serveur.",
  };
  return (
    <div className="admin-console">
      <div className="admin-head"><div><p className="eyebrow">{isSuper ? "Super administration" : "Administration"}</p><h1>Console de supervision</h1></div><span className="status-pill">{session.mode === "server" ? "Session serveur" : "Session locale"}</span></div>
      <div className="admin-tabs" role="tablist" aria-label="Sections d’administration">
        {tabs.map((t) => <button key={t.id} role="tab" type="button" className={tab === t.id ? "is-active" : ""} aria-selected={tab === t.id} onClick={() => setTab(t.id)}><Glyph name={t.icon} />{t.label}</button>)}
      </div>
      <div role="tabpanel">
        {tab === "moderation" ? <AdministrationPage data={data} updateData={updateData} notify={notify} /> : (
          <section className="card"><div className="empty-state"><span className="empty-icon"><Glyph name="dns" /></span><h3>Branchement serveur requis</h3><p>{needsServer[tab]}</p></div></section>
        )}
      </div>
    </div>
  );
}
