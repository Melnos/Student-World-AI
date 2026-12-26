import { useState } from "react";
import type { FormEvent } from "react";
import { addLog, loadShared } from "./accounts";
import type { Account, OrgVerification, Report, ReportStatus, Role, Shared } from "./accounts";
import { provisionAdminAccount, updateAdminAccount } from "./firebaseAuth";
import { PasswordCard } from "./OrgSpace";
import type { SpaceProps } from "./OrgSpace";
import type { VerifiedOpportunity } from "./types";
import { Badge, Btn, Empty, Field, Heading, Notice, Stat, dateLabel, download, safeHttpUrl } from "./ui";

const EYEBROW = "Student World AI · Administration";
const ROLE_LABEL: Record<Role, string> = { student: "Étudiant", organization: "Organisation", admin: "Administrateur", superadmin: "Super administrateur" };
const today = () => new Date().toISOString().slice(0, 10);

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return <div className="bar-row"><span>{label}</span><div className="bar" aria-hidden="true"><i style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div><strong>{value}</strong></div>;
}
function purgeAccountData(id: string) { try { window.localStorage.removeItem(`student-world-ai.data.v2.${id}`); } catch { /* ignoré */ } }

export function AdminDashboard({ shared, onNavigate }: SpaceProps) {
  const pendingOrgs = shared.accounts.filter((a) => a.role === "organization" && a.org?.verification === "En attente").length;
  const pendingOffers = shared.offers.filter((o) => o.status === "En attente").length + shared.proposals.length;
  const openReports = shared.reports.filter((r) => r.status === "Ouvert").length;
  return (<>
    <Heading eyebrow={EYEBROW} title="Tableau de bord administratif" description="Surveille l’activité et traite les demandes en attente." />
    <section className="stats-grid" aria-label="Indicateurs">
      <Stat label="Utilisateurs" value={shared.accounts.length} icon="group" detail="comptes enregistrés" />
      <Stat label="Organisations à vérifier" value={pendingOrgs} icon="business" detail="en attente" />
      <Stat label="Publications à valider" value={pendingOffers} icon="fact_check" detail="offres et propositions" />
      <Stat label="Signalements ouverts" value={openReports} icon="flag" detail="à traiter" />
    </section>
    <div className="dashboard-grid">
      <section className="card"><div className="section-title-row"><div><p className="eyebrow">Récent</p><h2>Activité</h2></div><button className="text-button" type="button" onClick={() => onNavigate("admin-journal")}>Journal complet →</button></div>
        {shared.log.length ? <div className="record-list">{shared.log.slice(0, 6).map((l) => <article className="record-card" key={l.id}><div className="record-details"><h3>{l.action}</h3><p>{l.actor} · {dateLabel(l.at)}</p></div></article>)}</div> : <Empty icon="history" title="Aucune activité" text="Les actions importantes seront listées ici." />}
      </section>
      <section className="card"><p className="eyebrow">À traiter</p><h2>Raccourcis</h2><div className="form-stack">
        <Btn onClick={() => onNavigate("admin-validation")}>Valider des publications</Btn>
        <Btn kind="secondary" onClick={() => onNavigate("admin-organisations")}>Vérifier des organisations</Btn>
        <Btn kind="secondary" onClick={() => onNavigate("admin-signalements")}>Voir les signalements</Btn>
      </div></section>
    </div>
  </>);
}

export function AdminUsers({ account, shared, update, notify }: SpaceProps) {
  const [q, setQ] = useState(""); const [role, setRole] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const list = shared.accounts.filter((a) => (!role || a.role === role) && (a.name + a.email).toLowerCase().includes(q.toLowerCase()));
  const manageable = (a: Account) => a.id !== account.id && (account.role === "superadmin" || a.role === "student" || a.role === "organization");
  function toggle(a: Account) {
    const status = a.status === "Actif" ? "Suspendu" : "Actif";
    update((s) => addLog({ ...s, accounts: s.accounts.map((x) => (x.id === a.id ? { ...x, status } : x)) }, account.email, `${status === "Suspendu" ? "Suspension" : "Réactivation"} de ${a.email}`));
    notify(status === "Suspendu" ? "Compte suspendu." : "Compte réactivé.");
  }
  function remove(a: Account) {
    purgeAccountData(a.id);
    update((s) => addLog({ ...s, accounts: s.accounts.filter((x) => x.id !== a.id), offers: s.offers.filter((o) => o.ownerId !== a.id), verified: s.verified.filter((v) => v.ownerId !== a.id), received: s.received.filter((r) => r.ownerId !== a.id && r.applicantId !== a.id), session: s.session?.accountId === a.id ? null : s.session }, account.email, `Suppression de ${a.email}`));
    setConfirmId("");
    notify("Compte supprimé.");
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Gestion des utilisateurs" description="Recherche, suspends ou supprime des comptes." />
    <div className="toolbar"><input type="search" placeholder="Rechercher un nom ou une adresse" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Rôle" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Tous les rôles</option>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
    {list.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Nom</th><th>Rôle</th><th>Statut</th><th>Inscrit le</th><th /></tr></thead><tbody>
      {list.map((a) => <tr key={a.id}><td><strong>{a.name}</strong><br /><small>{a.email}</small></td><td>{ROLE_LABEL[a.role]}</td><td><Badge tone={a.status === "Actif" ? "ok" : "bad"}>{a.status}</Badge>{!a.emailVerified && <Badge tone="warn">E-mail non vérifié</Badge>}</td><td>{dateLabel(a.createdAt)}</td>
        <td className="row-actions">{manageable(a) ? (confirmId === a.id ? <><Btn kind="danger" onClick={() => remove(a)}>Confirmer la suppression</Btn><Btn kind="quiet" onClick={() => setConfirmId("")}>Annuler</Btn></> : <><Btn kind="secondary" onClick={() => toggle(a)}>{a.status === "Actif" ? "Suspendre" : "Réactiver"}</Btn><Btn kind="danger" onClick={() => setConfirmId(a.id)}>Supprimer</Btn></>) : <small>—</small>}</td></tr>)}
    </tbody></table></div> : <section className="card"><Empty icon="group" title="Aucun utilisateur" text="Aucun compte ne correspond à cette recherche." /></section>}
  </>);
}

export function AdminOrgs({ account, shared, update, notify }: SpaceProps) {
  const orgs = shared.accounts.filter((a) => a.role === "organization");
  function setVerification(a: Account, verification: OrgVerification) {
    if (!a.org) return;
    update((s) => addLog({ ...s, accounts: s.accounts.map((x) => (x.id === a.id && x.org ? { ...x, org: { ...x.org, verification } } : x)) }, account.email, `Organisation ${a.name} : ${verification}`));
    notify(`Organisation : ${verification.toLowerCase()}.`);
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Gestion des organisations" description="Vérifie l’identité des organisations avant qu’elles publient." />
    {orgs.length ? <div className="record-list">{orgs.map((a) => a.org && <article className="record-card" key={a.id}>
      <div className="record-details"><h3>{a.name}</h3><p>{a.org.type} · {a.org.country}</p><p className="muted">Contact : {a.org.contact} · {a.email}</p>{safeHttpUrl(a.org.website) ? <p><a href={safeHttpUrl(a.org.website)} target="_blank" rel="noreferrer">{a.org.website} ↗</a></p> : a.org.website && <p className="muted">{a.org.website}</p>}<p>{a.org.description}</p></div>
      <div className="record-actions"><Badge tone={a.org.verification === "Vérifiée" ? "ok" : a.org.verification === "Refusée" ? "bad" : "warn"}>{a.org.verification}</Badge>
        {a.org.verification !== "Vérifiée" && <Btn onClick={() => setVerification(a, "Vérifiée")}>Vérifier</Btn>}
        {a.org.verification !== "Refusée" && <Btn kind="secondary" onClick={() => setVerification(a, "Refusée")}>Refuser</Btn>}
        {a.org.verification !== "En attente" && <Btn kind="quiet" onClick={() => setVerification(a, "En attente")}>Remettre en attente</Btn>}</div>
    </article>)}</div> : <section className="card"><Empty icon="business" title="Aucune organisation" text="Les organisations inscrites apparaîtront ici." /></section>}
  </>);
}

export function AdminValidation({ account, shared, update, notify }: SpaceProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const pending = shared.offers.filter((o) => o.status === "En attente");
  function approve(id: string) {
    const o = shared.offers.find((x) => x.id === id); if (!o) return;
    const url = safeHttpUrl(o.officialUrl);
    if (!url) { notify("Le lien officiel de cette offre est invalide."); return; }
    const v: VerifiedOpportunity = { id: o.id, title: o.title, organizer: o.organizer, country: o.country, field: o.field, deadline: o.deadline, officialUrl: url, notes: o.description, submittedAt: o.createdAt.slice(0, 10), verifiedAt: today(), ownerId: o.ownerId, kind: o.kind };
    update((s) => addLog({ ...s, offers: s.offers.map((x) => (x.id === id ? { ...x, status: "Validée", reviewedAt: new Date().toISOString(), reviewNote: notes[id] ?? "" } : x)), verified: [v, ...s.verified.filter((x) => x.id !== id)] }, account.email, `Offre validée : ${o.title}`));
    setNotes((prev) => { const next = { ...prev }; delete next[id]; return next; });
    notify("Offre validée et publiée.");
  }
  function refuse(id: string) {
    const o = shared.offers.find((x) => x.id === id); if (!o) return;
    if (!(notes[id] ?? "").trim()) { notify("Explique le motif du refus dans la note."); return; }
    update((s) => addLog({ ...s, offers: s.offers.map((x) => (x.id === id ? { ...x, status: "Refusée", reviewedAt: new Date().toISOString(), reviewNote: notes[id] ?? "" } : x)) }, account.email, `Offre refusée : ${o.title}`));
    setNotes((prev) => { const next = { ...prev }; delete next[id]; return next; });
    notify("Offre refusée.");
  }
  function verifyProposal(id: string) {
    const p = shared.proposals.find((x) => x.id === id); if (!p) return;
    const url = safeHttpUrl(p.officialUrl);
    if (!url) { notify("Le lien officiel de cette proposition est invalide."); return; }
    update((s) => addLog({ ...s, proposals: s.proposals.filter((x) => x.id !== id), verified: [{ ...p, officialUrl: url, verifiedAt: today() }, ...s.verified] }, account.email, `Proposition vérifiée : ${p.title}`));
    notify("Proposition ajoutée au répertoire vérifié. Confirme-la depuis la source officielle.");
  }
  function rejectProposal(id: string) {
    update((s) => addLog({ ...s, proposals: s.proposals.filter((x) => x.id !== id) }, account.email, "Proposition rejetée"));
    notify("Proposition rejetée.");
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Validation des publications" description="Relis chaque offre avant qu’elle soit visible par les étudiants." />
    <section className="card"><div className="section-title-row"><div><p className="eyebrow">Organisations</p><h2>Offres à valider</h2></div><span className="count-chip">{pending.length} en attente</span></div>
      {pending.length ? <div className="record-list">{pending.map((o) => <article className="record-card" key={o.id}>
        <div className="record-details"><h3>{o.title}</h3><p>{o.organizer} · {o.kind} · {o.country} · date limite {dateLabel(o.deadline)}</p><p>{o.description}</p>{safeHttpUrl(o.officialUrl) && <p><a href={safeHttpUrl(o.officialUrl)} target="_blank" rel="noreferrer">Lien officiel</a></p>}
          <Field label="Note (obligatoire en cas de refus)"><input value={notes[o.id] ?? ""} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} maxLength={300} /></Field></div>
        <div className="record-actions"><Btn onClick={() => approve(o.id)}>Valider</Btn><Btn kind="danger" onClick={() => refuse(o.id)}>Refuser</Btn></div></article>)}</div>
        : <Empty icon="fact_check" title="Rien à valider" text="Les nouvelles offres d’organisations apparaîtront ici." />}
    </section>
    <section className="card"><div className="section-title-row"><div><p className="eyebrow">Étudiants</p><h2>Propositions d’étudiants</h2></div><span className="count-chip">{shared.proposals.length} en attente</span></div>
      {shared.proposals.length ? <div className="record-list">{shared.proposals.map((p) => <article className="record-card" key={p.id}>
        <div className="record-details"><h3>{p.title}</h3><p>{p.organizer} · {p.country} · {p.field}</p><p>{p.notes}</p>{safeHttpUrl(p.officialUrl) && <p><a href={safeHttpUrl(p.officialUrl)} target="_blank" rel="noreferrer">Lien officiel</a></p>}</div>
        <div className="record-actions"><Btn onClick={() => verifyProposal(p.id)}>Vérifier</Btn><Btn kind="danger" onClick={() => rejectProposal(p.id)}>Rejeter</Btn></div></article>)}</div>
        : <Empty icon="fact_check" title="Aucune proposition" text="Les offres proposées par des étudiants arriveront ici." />}
    </section>
  </>);
}

export function AdminReports({ account, shared, update, notify }: SpaceProps) {
  const [filter, setFilter] = useState("Ouvert");
  const [res, setRes] = useState<Record<string, string>>({});
  const list = shared.reports.filter((r) => !filter || r.status === filter);
  function close(r: Report, status: ReportStatus) {
    update((s) => addLog({ ...s, reports: s.reports.map((x) => (x.id === r.id ? { ...x, status, resolution: res[r.id] ?? "" } : x)) }, account.email, `Signalement ${status.toLowerCase()} : ${r.targetLabel}`));
    notify("Signalement mis à jour.");
  }
  function takeDown(r: Report) {
    update((s) => addLog({ ...s, offers: s.offers.map((o) => (o.id === r.targetId ? { ...o, status: "Retirée" } : o)), verified: s.verified.filter((v) => v.id !== r.targetId), reports: s.reports.map((x) => (x.id === r.id ? { ...x, status: "Traité", resolution: res[r.id] || "Offre retirée" } : x)) }, account.email, `Offre retirée après signalement : ${r.targetLabel}`));
    notify("Offre retirée.");
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Modération et signalements" description="Traite les signalements envoyés par les utilisateurs." />
    <div className="filter-row">{["Ouvert", "Traité", "Rejeté", ""].map((s) => <button key={s || "all"} type="button" className={`chip-button ${filter === s ? "on" : ""}`} onClick={() => setFilter(s)}>{s || "Tous"}</button>)}</div>
    {list.length ? <div className="record-list">{list.map((r) => <article className="record-card" key={r.id}>
      <div className="record-details"><h3>{r.targetLabel}</h3><p>Motif : {r.reason}</p><p className="muted">Signalé par {r.reporter} · {dateLabel(r.createdAt)}</p>
        {r.status === "Ouvert" ? <Field label="Décision (facultatif)"><input value={res[r.id] ?? ""} onChange={(e) => setRes({ ...res, [r.id]: e.target.value })} maxLength={300} /></Field> : r.resolution && <p className="muted">Décision : {r.resolution}</p>}</div>
      <div className="record-actions"><Badge tone={r.status === "Ouvert" ? "warn" : r.status === "Traité" ? "ok" : "neutral"}>{r.status}</Badge>
        {r.status === "Ouvert" && <>{shared.offers.some((o) => o.id === r.targetId) && <Btn kind="danger" onClick={() => takeDown(r)}>Retirer l’offre</Btn>}<Btn onClick={() => close(r, "Traité")}>Marquer traité</Btn><Btn kind="quiet" onClick={() => close(r, "Rejeté")}>Rejeter</Btn></>}</div>
    </article>)}</div> : <section className="card"><Empty icon="flag" title="Aucun signalement" text="Les signalements envoyés depuis les fiches d’offres apparaîtront ici." /></section>}
  </>);
}

function snapshot(shared: Shared) {
  return {
    generatedAt: new Date().toISOString(),
    accounts: { total: shared.accounts.length, students: shared.accounts.filter((a) => a.role === "student").length, organizations: shared.accounts.filter((a) => a.role === "organization").length, admins: shared.accounts.filter((a) => a.role === "admin" || a.role === "superadmin").length },
    offers: { total: shared.offers.length, pending: shared.offers.filter((o) => o.status === "En attente").length, validated: shared.offers.filter((o) => o.status === "Validée").length },
    applications: shared.received.length, reports: { total: shared.reports.length, open: shared.reports.filter((r) => r.status === "Ouvert").length },
  };
}

export function AdminStats({ shared }: SpaceProps) {
  const snap = snapshot(shared);
  const roleMax = Math.max(1, snap.accounts.students, snap.accounts.organizations, snap.accounts.admins);
  const offerMax = Math.max(1, ...(["En attente", "Validée", "Refusée", "Retirée"] as const).map((s) => shared.offers.filter((o) => o.status === s).length));
  return (<>
    <Heading eyebrow={EYEBROW} title="Rapports et statistiques" description="Vue d’ensemble de la plateforme." action={<Btn kind="secondary" onClick={() => download("rapport-student-world-ai.json", JSON.stringify(snap, null, 2), "application/json")}>Exporter le rapport</Btn>} />
    <section className="stats-grid"><Stat label="Étudiants" value={snap.accounts.students} icon="school" detail="comptes" /><Stat label="Organisations" value={snap.accounts.organizations} icon="business" detail="comptes" /><Stat label="Offres validées" value={snap.offers.validated} icon="verified" detail="visibles" /><Stat label="Candidatures" value={snap.applications} icon="move_to_inbox" detail="reçues par les organisations" /></section>
    <div className="dashboard-grid">
      <section className="card"><h2>Comptes par rôle</h2><Bar label="Étudiants" value={snap.accounts.students} max={roleMax} /><Bar label="Organisations" value={snap.accounts.organizations} max={roleMax} /><Bar label="Administrateurs" value={snap.accounts.admins} max={roleMax} /></section>
      <section className="card"><h2>Offres par statut</h2>{(["En attente", "Validée", "Refusée", "Retirée"] as const).map((s) => <Bar key={s} label={s} value={shared.offers.filter((o) => o.status === s).length} max={offerMax} />)}</section>
    </div>
    <p className="muted small">Ces indicateurs reflètent les données synchronisées de la plateforme. Les statistiques d’audience ne sont pas encore mesurées.</p>
  </>);
}

export function AdminLog({ shared }: SpaceProps) {
  const [q, setQ] = useState("");
  const list = shared.log.filter((l) => (l.action + l.actor).toLowerCase().includes(q.toLowerCase()));
  return (<>
    <Heading eyebrow={EYEBROW} title="Journal d’activité" description="Les 500 dernières actions enregistrées." />
    <div className="toolbar"><input type="search" placeholder="Filtrer le journal" aria-label="Filtrer" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {list.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Acteur</th><th>Action</th></tr></thead><tbody>{list.slice(0, 200).map((l) => <tr key={l.id}><td>{new Date(l.at).toLocaleString("fr-FR")}</td><td>{l.actor}</td><td>{l.action}</td></tr>)}</tbody></table></div>
      : <section className="card"><Empty icon="history" title="Journal vide" text="Aucune action ne correspond." /></section>}
  </>);
}

export function AdminSettings(props: SpaceProps) {
  return (<>
    <Heading eyebrow={EYEBROW} title="Paramètres d’administration" description="Sécurité de ton compte et état de la plateforme." />
    <div className="dashboard-grid"><PasswordCard notify={props.notify} />
      <section className="card"><p className="eyebrow">Plateforme</p><h2>État actuel</h2>
        <p>Inscriptions : <Badge tone={props.shared.settings.registrationOpen ? "ok" : "bad"}>{props.shared.settings.registrationOpen ? "ouvertes" : "fermées"}</Badge></p>
        <p>Vérification des organisations : <Badge tone="neutral">{props.shared.settings.requireOrgVerification ? "obligatoire" : "désactivée"}</Badge></p>
        {props.account.role !== "superadmin" && <p className="muted small">Seul le super administrateur peut modifier ces paramètres sensibles.</p>}</section></div>
  </>);
}

export function SuperAdmins({ shared, update, notify }: SpaceProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState("");
  const admins = shared.accounts.filter((a) => a.role === "admin" || a.role === "superadmin");
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const form = e.currentTarget; const f = new FormData(form);
    try {
      await provisionAdminAccount({
        name: String(f.get("name") ?? "").trim(),
        email: String(f.get("email") ?? "").trim(),
        password: String(f.get("password") ?? ""),
      });
      const latest = await loadShared();
      update(() => latest);
      notify("Administrateur créé dans Firebase Authentication.");
      form.reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Le compte administrateur n’a pas pu être créé.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle(a: Account) {
    if (busy) return;
    setError(""); setBusy(true);
    const action = a.status === "Actif" ? "suspend" : "restore";
    try {
      await updateAdminAccount(a.id, action);
      const latest = await loadShared();
      update(() => latest);
      notify(action === "suspend" ? "Administrateur suspendu." : "Administrateur réactivé.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Le statut du compte n’a pas pu être modifié.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(a: Account) {
    if (busy) return;
    setError(""); setBusy(true);
    try {
      await updateAdminAccount(a.id, "remove");
      const latest = await loadShared();
      update(() => latest);
      setConfirmId("");
      notify("Administrateur retiré.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "L’administrateur n’a pas pu être retiré.");
    } finally {
      setBusy(false);
    }
  }
  return (<>
    <Heading eyebrow="Student World AI · Super administration" title="Administrateurs" description="Seul le super administrateur peut créer ou retirer des administrateurs." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="card"><h2>Créer un administrateur</h2><form className="form-stack" onSubmit={create}>
      <Field label="Nom"><input name="name" required maxLength={100} disabled={busy} /></Field><Field label="Adresse e-mail"><input name="email" type="email" required disabled={busy} /></Field>
      <Field label="Mot de passe temporaire"><input name="password" type="password" required minLength={8} autoComplete="new-password" disabled={busy} /></Field>
      <div><Btn type="submit" disabled={busy}>{busy ? "Création…" : "Créer"}</Btn></div></form></section>
    <section className="card"><h2>Équipe d’administration</h2><div className="record-list">{admins.map((a) => <article className="record-card" key={a.id}>
      <div className="record-details"><h3>{a.name}</h3><p>{a.email} · {ROLE_LABEL[a.role]}</p></div>
      <div className="record-actions"><Badge tone={a.status === "Actif" ? "ok" : "bad"}>{a.status}</Badge>{a.role === "admin" && (confirmId === a.id ? <><Btn kind="danger" disabled={busy} onClick={() => void remove(a)}>Confirmer</Btn><Btn kind="quiet" disabled={busy} onClick={() => setConfirmId("")}>Annuler</Btn></> : <><Btn kind="secondary" disabled={busy} onClick={() => void toggle(a)}>{a.status === "Actif" ? "Suspendre" : "Réactiver"}</Btn><Btn kind="danger" disabled={busy} onClick={() => setConfirmId(a.id)}>Retirer</Btn></>)}</div></article>)}</div></section>
  </>);
}

export function SuperTools({ account, shared, update, notify }: SpaceProps) {
  const [sure, setSure] = useState(false);
  function setting(key: "registrationOpen" | "requireOrgVerification", value: boolean) {
    update((s) => addLog({ ...s, settings: { ...s.settings, [key]: value } }, account.email, `Paramètre ${key} : ${value ? "activé" : "désactivé"}`));
  }
  function purge() {
    if (!sure) { setSure(true); return; }
    shared.accounts.forEach((a) => purgeAccountData(a.id));
    update((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id === account.id), offers: [], received: [], reports: [], proposals: [], verified: [], log: [] }));
    notify("Données de démonstration effacées."); setSure(false);
  }
  return (<>
    <Heading eyebrow="Student World AI · Super administration" title="Outils avancés" description="Paramètres sensibles et opérations globales." />
    <Notice kind="warning">Ces réglages agissent sur l’ensemble de la plateforme et sont contrôlés côté serveur lorsque le backend est connecté.</Notice>
    <section className="card"><h2>Paramètres sensibles</h2>
      <label className="privacy-setting"><input type="checkbox" checked={shared.settings.registrationOpen} onChange={(e) => setting("registrationOpen", e.target.checked)} /><span><strong>Inscriptions ouvertes</strong><small>Désactive pour empêcher toute nouvelle inscription.</small></span></label>
      <label className="privacy-setting"><input type="checkbox" checked={shared.settings.requireOrgVerification} onChange={(e) => setting("requireOrgVerification", e.target.checked)} /><span><strong>Vérification obligatoire des organisations</strong><small>Une organisation doit être vérifiée avant de publier.</small></span></label>
    </section>
    <section className="card"><h2>Données</h2><div className="form-stack">
      <div><Btn kind="secondary" onClick={() => download("donnees-plateforme.json", JSON.stringify({ ...shared, accounts: shared.accounts.map(({ hash, salt, verifyCode, resetCode, ...rest }) => { void hash; void salt; void verifyCode; void resetCode; return rest; }) }, null, 2), "application/json")}>Exporter les données (sans mots de passe)</Btn></div>
      <div className="record-actions"><Btn kind="danger" onClick={purge}>{sure ? "Confirmer : tout effacer sauf mon compte" : "Effacer les données de démonstration"}</Btn>{sure && <Btn kind="quiet" onClick={() => setSure(false)}>Annuler</Btn>}</div></div></section>
  </>);
}

