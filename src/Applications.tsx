import { useState } from "react";
import type { FormEvent } from "react";
import type { AppData, Application, ApplicationStatus } from "./types";
import { Btn, Empty, Field, Heading, Modal, Stat, Sym, dateLabel } from "./ui";

type UpdateData = (update: (current: AppData) => AppData) => void;
const STEPS: { status: ApplicationStatus; hint: string }[] = [
  { status: "À préparer", hint: "Rassemble tes pièces" },
  { status: "En cours", hint: "Dossier en rédaction" },
  { status: "Envoyée", hint: "Dossier déposé" },
  { status: "Acceptée", hint: "Bonne nouvelle" },
];
const daysLeft = (deadline: string) => (deadline ? Math.ceil((new Date(`${deadline}T12:00:00`).getTime() - Date.now()) / 864e5) : null);

export default function ApplicationsBoard({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: (m: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState("");
  const [filter, setFilter] = useState<"Toutes" | ApplicationStatus>("Toutes");
  const list = data.applications.filter((a) => filter === "Toutes" || a.status === filter);
  const count = (s: ApplicationStatus) => data.applications.filter((a) => a.status === s).length;
  const setStatus = (id: string, status: ApplicationStatus) => updateData((c) => ({ ...c, applications: c.applications.map((a) => (a.id === id ? { ...a, status } : a)) }));
  const setNotes = (id: string, notes: string) => updateData((c) => ({ ...c, applications: c.applications.map((a) => (a.id === id ? { ...a, notes } : a)) }));
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const app: Application = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, title: v("title"), organization: v("organization"), deadline: v("deadline"), status: "À préparer", notes: v("notes") };
    updateData((c) => ({ ...c, applications: [app, ...c.applications] }));
    setAdding(false); notify("Candidature ajoutée à ton suivi.");
  }
  return (<>
    <Heading eyebrow="Student World AI · Suivi" title="Suivi des candidatures" description="Chaque dossier, son étape, sa date limite et tes prochaines actions." action={<Btn onClick={() => setAdding(true)}>＋ Ajouter une candidature</Btn>} />
    <section className="stats-grid">
      <Stat label="Suivies" value={data.applications.length} icon="assignment" detail="au total" />
      <Stat label="À préparer" value={count("À préparer") + count("En cours")} icon="edit_document" detail="à finaliser" />
      <Stat label="Envoyées" value={count("Envoyée")} icon="send" detail="en attente de réponse" />
      <Stat label="Acceptées" value={count("Acceptée")} icon="celebration" detail="bravo" />
    </section>
    <div className="filter-row">{(["Toutes", "À préparer", "En cours", "Envoyée", "Acceptée", "Refusée"] as const).map((s) => <button key={s} type="button" className={`chip-button ${filter === s ? "on" : ""}`} onClick={() => setFilter(s)}>{s}</button>)}</div>
    {list.length ? <div className="application-list">{list.map((a, i) => {
      const left = daysLeft(a.deadline); const refused = a.status === "Refusée"; const idx = STEPS.findIndex((s) => s.status === a.status);
      return (
        <article className={`application-card ${refused ? "is-refused" : ""}`} key={a.id} style={{ animationDelay: `${i * 60}ms` }}>
          <header><div><h3>{a.title}</h3><p>{a.organization || "Organisation non précisée"}</p></div>
            <div className="deadline">{a.deadline ? <><strong>{dateLabel(a.deadline)}</strong><span className={left !== null && left <= 7 && !refused && a.status !== "Acceptée" ? "urgent" : ""}>{left === null ? "" : left < 0 ? "Date dépassée" : left === 0 ? "Aujourd’hui" : `J-${left}`}</span></> : <span>Pas de date limite</span>}</div></header>
          <ol className="stepper" aria-label="Étapes de la candidature">
            {STEPS.map((s, k) => <li key={s.status} className={!refused && k <= idx ? "done" : ""}><button type="button" onClick={() => setStatus(a.id, s.status)} aria-current={k === idx ? "step" : undefined}><span className="step-dot">{!refused && k < idx ? <Sym>check</Sym> : k + 1}</span><strong>{s.status}</strong><small>{s.hint}</small></button></li>)}
          </ol>
          <div className="application-foot">
            <label className="field"><span>Notes et prochaines actions</span><textarea defaultValue={a.notes} rows={3} maxLength={800} onBlur={(e) => { if (e.target.value !== a.notes) setNotes(a.id, e.target.value); }} /></label>
            <div className="record-actions">
              <Btn kind={refused ? "primary" : "quiet"} onClick={() => setStatus(a.id, refused ? "À préparer" : "Refusée")}>{refused ? "Rouvrir" : "Marquer refusée"}</Btn>
              {confirmRemoveId === a.id ? (
                <><Btn kind="danger" onClick={() => { updateData((c) => ({ ...c, applications: c.applications.filter((x) => x.id !== a.id) })); setConfirmRemoveId(""); notify("Candidature retirée."); }}>Confirmer</Btn><Btn kind="quiet" onClick={() => setConfirmRemoveId("")}>Annuler</Btn></>
              ) : (
                <Btn kind="quiet" onClick={() => setConfirmRemoveId(a.id)}>Retirer</Btn>
              )}
            </div>
          </div>
        </article>);
    })}</div> : <section className="card"><Empty icon="assignment" title="Aucune candidature ici" text="Ajoute une candidature ou démarre-en une depuis la fiche d’une opportunité." action={<Btn onClick={() => setAdding(true)}>＋ Ajouter une candidature</Btn>} /></section>}
    {adding && <Modal title="Ajouter une candidature" onClose={() => setAdding(false)}>
      <form className="form-stack" onSubmit={add}>
        <Field label="Intitulé"><input name="title" required maxLength={120} /></Field>
        <Field label="Organisation"><input name="organization" maxLength={120} /></Field>
        <Field label="Date limite"><input name="deadline" type="date" /></Field>
        <Field label="Notes"><textarea name="notes" rows={3} maxLength={800} /></Field>
        <div><Btn type="submit">Ajouter</Btn></div></form></Modal>}
  </>);
}
