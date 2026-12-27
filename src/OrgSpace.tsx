import { useState } from "react";
import type { FormEvent } from "react";
import { APPLICANT_STATUSES, OFFER_KINDS, addLog, isDeadlineExpired, makeId, passwordProblem } from "./accounts";
import type { Account, ApplicantStatus, OfferKind, OfferStatus, OrgOffer, ReceivedApplication, Shared } from "./accounts";
import { updateCurrentPassword } from "./firebaseAuth";
import { FAMILIES, countryNames } from "./families";
import type { PageId } from "./types";
import { Badge, Btn, Empty, Field, Heading, Modal, Notice, Stat, dateLabel, safeHttpUrl } from "./ui";

export type SpaceProps = { account: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; notify: (m: string) => void; onNavigate: (p: PageId, contextId?: string) => void };
const EYEBROW = "Student World AI · Espace organisation";
const COUNTRIES = countryNames();
const ORG_TYPES = ["Entreprise", "ONG", "Université ou établissement", "Association", "Institution publique", "Autre"];
export const offerTone = (s: OfferStatus) => (s === "Validée" ? "ok" : s === "En attente" ? "warn" : s === "Refusée" ? "bad" : "neutral");
const appTone = (s: ApplicantStatus) => (s === "Retenue" ? "ok" : s === "Refusée" ? "bad" : s === "En examen" ? "warn" : "neutral");

export function PasswordCard({ notify }: Pick<SpaceProps, "notify">) {
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const form = e.currentTarget; const f = new FormData(form);
    if (String(f.get("next")) !== String(f.get("confirm"))) { setError("Les deux mots de passe ne correspondent pas."); return; }
    const problem = passwordProblem(String(f.get("next") ?? ""));
    if (problem) { setError(problem); return; }
    try {
      await updateCurrentPassword(String(f.get("current") ?? ""), String(f.get("next") ?? ""));
      notify("Mot de passe modifié.");
      form.reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Le mot de passe n’a pas pu être modifié.");
    }
  }
  return (
    <section className="card"><p className="eyebrow">Sécurité</p><h2>Changer le mot de passe</h2>
      <form className="form-stack" onSubmit={submit}>
        <Field label="Mot de passe actuel"><input name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="Nouveau mot de passe"><input name="next" type="password" autoComplete="new-password" required minLength={8} /></Field>
        <Field label="Confirmer"><input name="confirm" type="password" autoComplete="new-password" required minLength={8} /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div><Btn type="submit">Modifier</Btn></div>
      </form>
    </section>
  );
}

export function OrgDashboard({ account, shared, onNavigate }: SpaceProps) {
  const offers = shared.offers.filter((o) => o.ownerId === account.id);
  const apps = shared.received.filter((r) => r.ownerId === account.id);
  const verification = account.org?.verification ?? "En attente";
  return (<>
    <Heading eyebrow={EYEBROW} title={`Bonjour ${account.name}`} description="Publie tes opportunités et suis les candidatures reçues." />
    {verification !== "Vérifiée" && <Notice kind="warning">{verification === "Refusée" ? "La vérification de ton organisation a été refusée. Contacte l’équipe de la plateforme." : "Ton organisation est en attente de vérification. Tu pourras publier des offres dès qu’elle sera validée."}</Notice>}
    <section className="stats-grid" aria-label="Résumé">
      <Stat label="Offres publiées" value={offers.filter((o) => o.status === "Validée" && !isDeadlineExpired(o.deadline)).length} icon="campaign" detail="actives et visibles" />
      <Stat label="En attente" value={offers.filter((o) => o.status === "En attente").length} icon="hourglass_top" detail="en cours de validation" />
      <Stat label="Candidatures reçues" value={apps.length} icon="move_to_inbox" detail="au total" />
      <Stat label="À examiner" value={apps.filter((a) => a.status === "Reçue").length} icon="visibility" detail="nouvelles candidatures" />
    </section>
    <div className="dashboard-grid">
      <section className="card"><div className="section-title-row"><div><p className="eyebrow">Récent</p><h2>Dernières candidatures</h2></div><button type="button" className="text-button" onClick={() => onNavigate("candidatures-recues")}>Tout voir →</button></div>
        {apps.length ? <div className="record-list">{apps.slice(0, 5).map((a) => <article className="record-card" key={a.id}><div className="record-details"><h3>{a.applicantName}</h3><p>{a.offerTitle} · {dateLabel(a.submittedAt)}</p></div><Badge tone={appTone(a.status)}>{a.status}</Badge></article>)}</div>
          : <Empty icon="move_to_inbox" title="Aucune candidature" text="Les candidatures arriveront ici dès que des étudiants postuleront à tes offres." />}
      </section>
      <section className="card"><p className="eyebrow">Raccourcis</p><h2>Que veux-tu faire ?</h2>
        <div className="form-stack"><Btn onClick={() => onNavigate("organisation-publier")}>Publier une opportunité</Btn><Btn kind="secondary" onClick={() => onNavigate("organisation-offres")}>Gérer mes offres</Btn><Btn kind="secondary" onClick={() => onNavigate("organisation-profil")}>Modifier le profil</Btn></div>
      </section>
    </div>
  </>);
}

export function OrgProfile({ account, update, notify }: SpaceProps) {
  const org = account.org;
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    if (!org) return;
    const rawSite = v("website");
    const website = rawSite ? safeHttpUrl(rawSite) : "";
    if (rawSite && !website) { notify("Indique une adresse web valide commençant par http:// ou https://."); return; }
    const nextName = v("name");
    update((s) => addLog({
      ...s,
      accounts: s.accounts.map((a) => a.id === account.id ? { ...a, name: nextName, org: { ...org, type: v("type"), country: v("country"), website: website ?? "", contact: v("contact"), description: v("description") } } : a),
      offers: s.offers.map((o) => o.ownerId === account.id ? { ...o, organizer: nextName } : o),
    }, account.email, "Profil de l’organisation modifié"));
    notify("Profil de l’organisation enregistré.");
  }
  if (!org) return null;
  return (<>
    <Heading eyebrow={EYEBROW} title="Profil de l’organisation" description="Ces informations sont visibles par les étudiants et par l’équipe de vérification." />
    <section className="card organization-form-card"><form className="form-stack" onSubmit={save}>
      <Field label="Nom de l’organisation"><input name="name" defaultValue={account.name} required maxLength={120} /></Field>
      <Field label="Type"><select name="type" defaultValue={org.type}>{ORG_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Pays"><input name="country" list="org-countries" defaultValue={org.country} required /><datalist id="org-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
      <Field label="Site web officiel"><input name="website" type="url" defaultValue={org.website} /></Field>
      <Field label="Personne à contacter"><input name="contact" defaultValue={org.contact} required /></Field>
      <Field label="Présentation"><textarea name="description" rows={4} defaultValue={org.description} required maxLength={600} /></Field>
      <p className="muted small">Adresse du compte : {account.email} · Vérification : {org.verification}</p>
      <div><Btn type="submit">Enregistrer</Btn></div>
    </form></section>
  </>);
}

export function OrgPublish({ account, shared, update, notify, onNavigate }: SpaceProps) {
  const [error, setError] = useState("");
  const org = account.org;
  const blocked = shared.settings.requireOrgVerification && org?.verification !== "Vérifiée";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    if (blocked) { setError("Ton organisation doit d’abord être vérifiée."); return; }
    const url = safeHttpUrl(v("url"));
    if (!url) { setError("Indique un lien officiel valide (http:// ou https://)."); return; }
    const deadline = v("deadline");
    if (deadline && deadline < new Date().toISOString().slice(0, 10)) { setError("La date limite ne peut pas être dans le passé."); return; }
    const offer: OrgOffer = { id: makeId(), ownerId: account.id, organizer: account.name, title: v("title"), kind: v("kind") as OfferKind, field: v("field"), country: v("country"), deadline, officialUrl: url, description: v("description"), status: "En attente", createdAt: new Date().toISOString(), reviewNote: "", reviewedAt: "" };
    update((s) => addLog({ ...s, offers: [offer, ...s.offers] }, account.email, `Offre soumise : ${offer.title}`));
    e.currentTarget.reset();
    notify("Offre envoyée pour validation.");
    onNavigate("organisation-offres");
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Publier une opportunité" description="Bourse, stage, emploi, formation ou concours : l’offre est relue avant d’être visible." />
    {blocked && <Notice kind="warning">La publication est disponible une fois ton organisation vérifiée par l’équipe.</Notice>}
    <section className="card"><form className="form-stack" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Titre"><input name="title" required maxLength={140} /></Field>
        <Field label="Type d’opportunité"><select name="kind" defaultValue="Bourse">{OFFER_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Domaine"><select name="field" defaultValue="Tous domaines"><option>Tous domaines</option>{FAMILIES.map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label="Pays"><input name="country" list="pub-countries" defaultValue={org?.country ?? ""} required /><datalist id="pub-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Date limite"><input name="deadline" type="date" required min={new Date().toISOString().slice(0, 10)} /></Field>
        <Field label="Lien officiel"><input name="url" type="url" placeholder="https://" required /></Field>
      </div>
      <Field label="Description, conditions et profil recherché"><textarea name="description" rows={5} required maxLength={1500} /></Field>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div><Btn type="submit" disabled={blocked}>Envoyer pour validation</Btn></div>
    </form></section>
  </>);
}

export function OrgOffers({ account, shared, update, notify, onNavigate }: SpaceProps) {
  const [filter, setFilter] = useState("Toutes");
  const [confirmAction, setConfirmAction] = useState<{ id: string; kind: "withdraw" | "remove" } | null>(null);
  const [editing, setEditing] = useState<OrgOffer | null>(null);
  const [editError, setEditError] = useState("");
  const mine = shared.offers.filter((o) => o.ownerId === account.id && (filter === "Toutes" || o.status === filter));
  function withdraw(o: OrgOffer) {
    update((s) => addLog({ ...s, offers: s.offers.map((x) => (x.id === o.id ? { ...x, status: "Retirée" } : x)), verified: s.verified.filter((v) => v.id !== o.id) }, account.email, `Offre retirée : ${o.title}`));
    setConfirmAction(null);
    notify("Offre retirée.");
  }
  function remove(o: OrgOffer) {
    update((s) => addLog({ ...s, offers: s.offers.filter((x) => x.id !== o.id), verified: s.verified.filter((v) => v.id !== o.id) }, account.email, `Offre supprimée : ${o.title}`));
    setConfirmAction(null);
    notify("Offre supprimée.");
  }
  function saveEdit(e: FormEvent<HTMLFormElement>, target: OrgOffer) {
    e.preventDefault(); setEditError("");
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const url = safeHttpUrl(v("url"));
    if (!url) { setEditError("Indique un lien officiel valide (http:// ou https://)."); return; }
    const deadline = v("deadline");
    if (deadline && deadline < new Date().toISOString().slice(0, 10)) { setEditError("La date limite ne peut pas être dans le passé."); return; }
    if (target.status === "En attente") {
      update((s) => addLog({
        ...s,
        offers: s.offers.map((x) => x.id === target.id ? { ...x, title: v("title"), kind: v("kind") as OfferKind, field: v("field"), country: v("country"), deadline, officialUrl: url, description: v("description") } : x),
      }, account.email, `Offre modifiée : ${v("title")}`));
      notify("Offre mise à jour.");
    } else {
      const resubmitted: OrgOffer = {
        id: makeId(), ownerId: account.id, organizer: account.name, title: v("title"), kind: v("kind") as OfferKind, field: v("field"), country: v("country"), deadline, officialUrl: url, description: v("description"),
        status: "En attente", createdAt: new Date().toISOString(), reviewNote: "", reviewedAt: "",
      };
      update((s) => addLog({ ...s, offers: [resubmitted, ...s.offers] }, account.email, `Offre resoumise : ${resubmitted.title}`));
      notify("Nouvelle version envoyée pour validation.");
    }
    setEditing(null);
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Gestion des offres" description="Suis l’état de tes publications." action={<Btn onClick={() => onNavigate("organisation-publier")}>Publier une offre</Btn>} />
    <div className="filter-row">{["Toutes", "En attente", "Validée", "Refusée", "Retirée"].map((s) => <button key={s} type="button" className={`chip-button ${filter === s ? "on" : ""}`} onClick={() => setFilter(s)}>{s}</button>)}</div>
    {mine.length ? <div className="record-list">{mine.map((o) => {
      const count = shared.received.filter((r) => r.offerId === o.id).length;
      const confirmingWithdraw = confirmAction?.id === o.id && confirmAction.kind === "withdraw";
      const confirmingRemove = confirmAction?.id === o.id && confirmAction.kind === "remove";
      const expired = isDeadlineExpired(o.deadline);
      return (<article className="record-card" key={o.id}>
        <div className="record-details"><h3>{o.title}</h3><p>{o.kind} · {o.field} · date limite {dateLabel(o.deadline)}{expired ? " (dépassée)" : ""}</p>
          {o.reviewNote && <p className="muted">Note de l’équipe : {o.reviewNote}</p>}
          {expired && o.status === "Validée" && <p className="muted small">Masquée aux étudiants car la date limite est passée. Relance-la avec une nouvelle date si besoin.</p>}
          <p className="muted">{count} candidature(s)</p></div>
        <div className="record-actions">
          <Badge tone={expired && o.status === "Validée" ? "bad" : offerTone(o.status)}>{expired && o.status === "Validée" ? "Expirée" : o.status}</Badge>
          {(o.status !== "Validée" || expired) && <Btn kind="secondary" onClick={() => { setEditError(""); setEditing(o); }}>{o.status === "En attente" ? "Modifier" : expired ? "Relancer" : "Corriger et resoumettre"}</Btn>}
          {o.status === "Validée" && !expired && (confirmingWithdraw ? <><Btn kind="danger" onClick={() => withdraw(o)}>Confirmer</Btn><Btn kind="quiet" onClick={() => setConfirmAction(null)}>Annuler</Btn></> : <Btn kind="secondary" onClick={() => setConfirmAction({ id: o.id, kind: "withdraw" })}>Retirer</Btn>)}
          {(o.status !== "Validée" || expired) && (confirmingRemove ? <><Btn kind="danger" onClick={() => remove(o)}>Confirmer</Btn><Btn kind="quiet" onClick={() => setConfirmAction(null)}>Annuler</Btn></> : <Btn kind="quiet" onClick={() => setConfirmAction({ id: o.id, kind: "remove" })}>Supprimer</Btn>)}</div>
      </article>);
    })}</div> : <section className="card"><Empty icon="work_outline" title="Aucune offre" text="Publie ta première opportunité pour toucher les étudiants." action={<Btn onClick={() => onNavigate("organisation-publier")}>Publier une offre</Btn>} /></section>}
    {editing && <Modal title={editing.status === "En attente" ? "Modifier l’offre" : "Corriger et resoumettre l’offre"} onClose={() => setEditing(null)}>
      <form className="form-stack" onSubmit={(e) => saveEdit(e, editing)}>
        <Field label="Titre"><input name="title" defaultValue={editing.title} required maxLength={140} /></Field>
        <div className="form-grid">
          <Field label="Type d’opportunité"><select name="kind" defaultValue={editing.kind}>{OFFER_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Domaine"><select name="field" defaultValue={editing.field}><option>Tous domaines</option>{FAMILIES.map((f) => <option key={f}>{f}</option>)}</select></Field>
          <Field label="Pays"><input name="country" list="edit-countries" defaultValue={editing.country} required /><datalist id="edit-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
          <Field label="Date limite"><input name="deadline" type="date" defaultValue={editing.deadline} required min={new Date().toISOString().slice(0, 10)} /></Field>
        </div>
        <Field label="Lien officiel"><input name="url" type="url" defaultValue={editing.officialUrl} required /></Field>
        <Field label="Description, conditions et profil recherché"><textarea name="description" rows={4} defaultValue={editing.description} required maxLength={1500} /></Field>
        {editError && <p className="form-error" role="alert">{editError}</p>}
        <div className="form-actions"><Btn kind="secondary" onClick={() => setEditing(null)}>Annuler</Btn><Btn type="submit">{editing.status === "En attente" ? "Enregistrer" : "Envoyer la nouvelle version"}</Btn></div>
      </form>
    </Modal>}
  </>);
}

export function OrgApplications({ account, shared, update, notify }: SpaceProps) {
  const [offerFilter, setOfferFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [openId, setOpenId] = useState("");
  const mineOffers = shared.offers.filter((o) => o.ownerId === account.id);
  const list = shared.received.filter((r) => r.ownerId === account.id && (!offerFilter || r.offerId === offerFilter) && (!statusFilter || r.status === statusFilter));
  const current = shared.received.find((r) => r.id === openId && r.ownerId === account.id) ?? null;
  function save(e: FormEvent<HTMLFormElement>, r: ReceivedApplication) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const status = String(f.get("status")) as ApplicantStatus; const note = String(f.get("note") ?? "");
    update((s) => addLog({ ...s, received: s.received.map((x) => (x.id === r.id ? { ...x, status, note } : x)) }, account.email, `Candidature de ${r.applicantName} : ${status}`));
    notify("Candidature mise à jour."); setOpenId("");
  }
  return (<>
    <Heading eyebrow={EYEBROW} title="Candidatures reçues" description="Examine les profils et mets à jour le statut de chaque dossier." />
    <div className="toolbar">
      <select aria-label="Offre" value={offerFilter} onChange={(e) => setOfferFilter(e.target.value)}><option value="">Toutes les offres</option>{mineOffers.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select>
      <select aria-label="Statut" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">Tous les statuts</option>{APPLICANT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
    </div>
    {list.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Candidat</th><th>Offre</th><th>Reçue le</th><th>Statut</th><th /></tr></thead><tbody>
      {list.map((r) => <tr key={r.id}><td><strong>{r.applicantName}</strong><br /><small>{r.university}</small></td><td>{r.offerTitle}</td><td>{dateLabel(r.submittedAt)}</td><td><Badge tone={appTone(r.status)}>{r.status}</Badge></td><td><Btn kind="secondary" onClick={() => setOpenId(r.id)}>Détails</Btn></td></tr>)}
    </tbody></table></div> : <section className="card"><Empty icon="move_to_inbox" title="Aucune candidature" text="Quand un étudiant postule à l’une de tes offres, son dossier apparaît ici." /></section>}
    {current && <Modal title={current.applicantName} onClose={() => setOpenId("")}>
      <dl className="detail-list"><dt>Adresse e-mail</dt><dd>{current.applicantEmail}</dd><dt>Établissement</dt><dd>{current.university}</dd><dt>Filière</dt><dd>{current.field}{current.specialty ? ` · ${current.specialty}` : ""}</dd><dt>Offre</dt><dd>{current.offerTitle}</dd><dt>Reçue le</dt><dd>{dateLabel(current.submittedAt)}</dd></dl>
      <form className="form-stack" onSubmit={(e) => save(e, current)}>
        <Field label="Statut"><select name="status" defaultValue={current.status}>{APPLICANT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Notes internes"><textarea name="note" rows={3} defaultValue={current.note} maxLength={800} /></Field>
        <div><Btn type="submit">Enregistrer</Btn></div>
      </form>
    </Modal>}
  </>);
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return <div className="bar-row"><span>{label}</span><div className="bar" aria-hidden="true"><i style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div><strong>{value}</strong></div>;
}

export function OrgStats({ account, shared }: SpaceProps) {
  const offers = shared.offers.filter((o) => o.ownerId === account.id);
  const apps = shared.received.filter((r) => r.ownerId === account.id);
  const maxO = Math.max(1, ...(["En attente", "Validée", "Refusée", "Retirée"] as OfferStatus[]).map((s) => offers.filter((o) => o.status === s).length));
  const maxA = Math.max(1, ...APPLICANT_STATUSES.map((s) => apps.filter((a) => a.status === s).length));
  return (<>
    <Heading eyebrow={EYEBROW} title="Statistiques" description="Un aperçu chiffré de tes offres et de tes candidatures." />
    <div className="dashboard-grid">
      <section className="card"><h2>Offres par statut</h2>{(["En attente", "Validée", "Refusée", "Retirée"] as OfferStatus[]).map((s) => <Bar key={s} label={s} value={offers.filter((o) => o.status === s).length} max={maxO} />)}</section>
      <section className="card"><h2>Candidatures par statut</h2>{APPLICANT_STATUSES.map((s) => <Bar key={s} label={s} value={apps.filter((a) => a.status === s).length} max={maxA} />)}</section>
    </div>
    <section className="card"><h2>Candidatures par offre</h2>
      {offers.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Offre</th><th>Statut</th><th>Candidatures</th></tr></thead><tbody>{offers.map((o) => <tr key={o.id}><td>{o.title}</td><td><Badge tone={offerTone(o.status)}>{o.status}</Badge></td><td>{apps.filter((a) => a.offerId === o.id).length}</td></tr>)}</tbody></table></div> : <Empty icon="bar_chart" title="Pas encore de données" text="Les statistiques apparaîtront après ta première publication." />}
      <p className="muted small">Le nombre de vues des offres n’est pas encore mesuré.</p>
    </section>
  </>);
}

export function OrgNotifications({ account, shared }: SpaceProps) {
  const items: { id: string; at: string; title: string; text: string }[] = [];
  shared.offers.filter((o) => o.ownerId === account.id && o.reviewedAt).forEach((o) => items.push({ id: `o-${o.id}`, at: o.reviewedAt, title: `Offre ${o.status === "Validée" ? "validée" : o.status === "Refusée" ? "refusée" : "mise à jour"}`, text: `${o.title}${o.reviewNote ? ` — ${o.reviewNote}` : ""}` }));
  shared.received.filter((r) => r.ownerId === account.id).forEach((r) => items.push({ id: `a-${r.id}`, at: r.submittedAt, title: "Nouvelle candidature", text: `${r.applicantName} a postulé à « ${r.offerTitle} ».` }));
  items.sort((a, b) => b.at.localeCompare(a.at));
  return (<>
    <Heading eyebrow={EYEBROW} title="Notifications" description="Les décisions de l’équipe et les nouvelles candidatures." />
    {items.length ? <div className="record-list">{items.map((i) => <article className="record-card" key={i.id}><div className="record-details"><h3>{i.title}</h3><p>{i.text}</p><p className="muted">{dateLabel(i.at)}</p></div></article>)}</div>
      : <section className="card"><Empty icon="notifications" title="Rien pour l’instant" text="Tu seras prévenu ici quand une offre sera examinée ou qu’un étudiant postulera." /></section>}
  </>);
}

export function OrgSettings(props: SpaceProps) {
  return (<>
    <Heading eyebrow={EYEBROW} title="Paramètres" description="Sécurité et informations du compte." />
    <div className="dashboard-grid"><PasswordCard notify={props.notify} />
      <section className="card"><p className="eyebrow">Compte</p><h2>{props.account.email}</h2><p>Créé le {dateLabel(props.account.createdAt)}. Session sécurisée via Firebase Authentication.</p></section></div>
  </>);
}
