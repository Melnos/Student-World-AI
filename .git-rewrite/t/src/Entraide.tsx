import { useState } from "react";
import type { FormEvent } from "react";
import { addLog, ensureDirectThread, makeId } from "./accounts";
import type { HelpPost } from "./accounts";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Badge, Btn, Empty, Field, Heading, Notice, Sym, dateLabel } from "./ui";

// Choix du public d'un message : tout le monde, mon domaine, ou des domaines précis.
export function AudiencePicker({ value, onChange, myField }: { value: string[]; onChange: (v: string[]) => void; myField: string }) {
  const [mode, setMode] = useState<"all" | "mine" | "pick">(value.length === 0 ? "all" : "pick");
  const [q, setQ] = useState("");
  function pick(m: "all" | "mine" | "pick") {
    setMode(m);
    onChange(m === "all" ? [] : m === "mine" ? (myField ? [myField] : []) : value);
  }
  const shown = FAMILIES.filter((f) => f.toLowerCase().includes(q.toLowerCase()));
  return (
    <fieldset className="audience"><legend>Qui est concerné ?</legend>
      <div className="seg three">
        <button type="button" className={mode === "all" ? "on" : ""} onClick={() => pick("all")}>Tout le monde</button>
        <button type="button" className={mode === "mine" ? "on" : ""} onClick={() => pick("mine")}>Mon domaine</button>
        <button type="button" className={mode === "pick" ? "on" : ""} onClick={() => pick("pick")}>Domaines choisis</button>
      </div>
      {mode === "pick" && <><input type="search" placeholder="Rechercher un domaine" aria-label="Rechercher un domaine" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="audience-list">{shown.map((f) => <label key={f}><input type="checkbox" checked={value.includes(f)} onChange={(e) => onChange(e.target.checked ? [...value, f] : value.filter((x) => x !== f))} />{f}</label>)}</div></>}
    </fieldset>
  );
}

export const postVisible = (post: HelpPost, accountId: string, field: string) => post.authorId === accountId || post.audience.length === 0 || post.audience.includes(field);

export default function HelpHub({ account, shared, update, notify, onNavigate }: SpaceProps) {
  const field = account.student?.field ?? "";
  const [tab, setTab] = useState<"forme" | "mine" | "all">("forme");
  const [audience, setAudience] = useState<string[]>([]);
  const mineProjects = shared.projects.filter((p) => p.ownerId === account.id);
  const list = shared.posts.filter((p) => (tab === "all" ? true : tab === "mine" ? p.authorId === account.id : p.authorId !== account.id && postVisible(p, account.id, field)));

  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form); const projectId = String(f.get("project") ?? "");
    const post: HelpPost = { id: makeId(), authorId: account.id, authorName: account.name, authorField: field, title: String(f.get("title") ?? "").trim(), detail: String(f.get("detail") ?? "").trim(), audience, projectId: projectId || undefined, createdAt: new Date().toISOString(), helpers: [], closed: false };
    if (projectId) update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === projectId ? { ...p, visibility: "Public" } : p)) }));
    update((s) => addLog({ ...s, posts: [post, ...s.posts] }, account.email, `Entraide : ${post.title}`));
    form.reset(); setAudience([]); setTab("mine"); notify(audience.length ? "Envoyé aux domaines choisis." : "Envoyé à tout le monde.");
  }
  function raiseHand(p: HelpPost) {
    if (p.helpers.some((h) => h.id === account.id)) return;
    update((s) => addLog({ ...s, posts: s.posts.map((x) => (x.id === p.id ? { ...x, helpers: [...x.helpers, { id: account.id, name: account.name, at: new Date().toISOString() }] } : x)) }, account.email, `Aide proposée : ${p.title}`));
    notify("L’auteur sait que tu peux l’aider.");
  }
  function write(p: HelpPost, otherId: string) {
    let target = "";
    update((s) => { const r = ensureDirectThread(s, account.id, otherId); target = r.threadId; return r.shared; });
    window.setTimeout(() => onNavigate("messages", target || p.id), 0);
  }
  function close(p: HelpPost) {
    update((s) => ({ ...s, posts: s.posts.map((x) => (x.id === p.id ? { ...x, closed: !x.closed } : x)) }));
  }

  return (<>
    <Heading eyebrow="Student World AI · Entraide" title="Entraide" description="Envoie une demande aux personnes concernées et reçois de l’aide." />
    <section className="card"><p className="eyebrow">Nouvelle demande</p><h2>De quoi as-tu besoin ?</h2>
      <form className="form-stack" onSubmit={publish}>
        <Field label="Titre"><input name="title" required maxLength={140} /></Field>
        <Field label="Détails"><textarea name="detail" rows={3} maxLength={800} required /></Field>
        {mineProjects.length > 0 && <Field label="Projet lié (facultatif)"><select name="project" defaultValue=""><option value="">Aucun</option>{mineProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <AudiencePicker value={audience} onChange={setAudience} myField={field} />
        <div><Btn type="submit">Envoyer la demande</Btn></div>
      </form></section>
    <div className="filter-row">{([["forme", "Pour moi"], ["mine", "Mes demandes"], ["all", "Toutes"]] as const).map(([k, l]) => <button key={k} type="button" className={`chip-button ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>{l}</button>)}</div>
    {list.length ? <div className="record-list">{list.map((p) => {
      const mine = p.authorId === account.id; const project = shared.projects.find((x) => x.id === p.projectId);
      return (<article className={`record-card help-card ${p.closed ? "is-closed" : ""}`} key={p.id}>
        <span className="record-icon"><Sym>volunteer_activism</Sym></span>
        <div className="record-details"><h3>{p.title}</h3><p>{p.authorName}{p.authorField ? ` · ${p.authorField}` : ""} · {dateLabel(p.createdAt)}</p><p>{p.detail}</p>
          <p className="chip-line">{p.audience.length ? p.audience.map((a) => <Badge key={a}>{a}</Badge>) : <Badge tone="ok">Tout le monde</Badge>}{p.closed && <Badge tone="neutral">Clôturée</Badge>}</p>
          {project && <p><button type="button" className="text-button" onClick={() => onNavigate("espace-travail", project.id)}>Ouvrir le projet « {project.name} » →</button></p>}
          {p.helpers.length > 0 && <p className="muted small">Peuvent aider : {p.helpers.map((h) => h.name).join(", ")}</p>}</div>
        <div className="record-actions">
          {!mine && !p.closed && <Btn onClick={() => raiseHand(p)} disabled={p.helpers.some((h) => h.id === account.id)}>{p.helpers.some((h) => h.id === account.id) ? "Main levée ✓" : "Je peux aider"}</Btn>}
          {!mine && <Btn kind="secondary" onClick={() => write(p, p.authorId)}>Écrire</Btn>}
          {mine && p.helpers.map((h) => <Btn key={h.id} kind="secondary" onClick={() => write(p, h.id)}>Écrire à {h.name}</Btn>)}
          {mine && <Btn kind="quiet" onClick={() => close(p)}>{p.closed ? "Rouvrir" : "Clôturer"}</Btn>}
        </div></article>);
    })}</div> : <section className="card"><Empty icon="volunteer_activism" title="Aucune demande ici" text={tab === "forme" ? "Les demandes qui concernent ton domaine apparaîtront ici." : "Rien pour le moment."} /></section>}
    <Notice>Tu peux limiter une demande à un domaine : seules les personnes concernées la reçoivent.</Notice>
  </>);
}
