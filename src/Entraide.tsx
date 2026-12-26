import { useState } from "react";
import type { FormEvent } from "react";
import { addLog, ensureDirectThread, makeId } from "./accounts";
import type { HelpPost } from "./accounts";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Badge, Btn, Empty, Field, Heading, Notice, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

// Choix du public d'un message : tout le monde, mon domaine, ou des domaines précis.
export function AudiencePicker({ value, onChange, myField }: { value: string[]; onChange: (v: string[]) => void; myField: string }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const [mode, setMode] = useState<"all" | "mine" | "pick">(value.length === 0 ? "all" : "pick");
  const [q, setQ] = useState("");
  function pick(m: "all" | "mine" | "pick") {
    setMode(m);
    onChange(m === "all" ? [] : m === "mine" ? (myField ? [myField] : []) : value);
  }
  const shown = FAMILIES.map((field, index) => ({ field, label: tr(`authFieldOption${index}`) }))
    .filter(({ field, label }) => `${field} ${label}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <fieldset className="audience"><legend>{tr("audienceQuestion")}</legend>
      <div className="seg three">
        <button type="button" className={mode === "all" ? "on" : ""} onClick={() => pick("all")}>{tr("audienceEveryone")}</button>
        <button type="button" className={mode === "mine" ? "on" : ""} onClick={() => pick("mine")}>{tr("audienceMyField")}</button>
        <button type="button" className={mode === "pick" ? "on" : ""} onClick={() => pick("pick")}>{tr("audienceSelectedFields")}</button>
      </div>
      {mode === "pick" && <><input type="search" placeholder={tr("audienceSearch")} aria-label={tr("audienceSearch")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="audience-list">{shown.map(({ field, label }) => <label key={field}><input type="checkbox" checked={value.includes(field)} onChange={(e) => onChange(e.target.checked ? [...value, field] : value.filter((x) => x !== field))} />{label}</label>)}</div></>}
    </fieldset>
  );
}

export const postVisible = (post: HelpPost, accountId: string, field: string) => post.authorId === accountId || post.audience.length === 0 || post.audience.includes(field);

export default function HelpHub({ account, shared, update, notify, onNavigate }: SpaceProps) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const fieldLabel = (field: string) => {
    const index = FAMILIES.indexOf(field);
    return index < 0 ? field : tr(`authFieldOption${index}`);
  };
  const field = account.student?.field ?? "";
  const [tab, setTab] = useState<"forme" | "mine" | "all">("forme");
  const [audience, setAudience] = useState<string[]>([]);
  const mineProjects = shared.projects.filter((p) => p.ownerId === account.id);
  const list = shared.posts.filter((p) => (tab === "all" ? true : tab === "mine" ? p.authorId === account.id : p.authorId !== account.id && postVisible(p, account.id, field)));

  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form); const projectId = String(f.get("project") ?? "");
    const post: HelpPost = { id: makeId(), authorId: account.id, authorName: account.name, authorField: field, title: String(f.get("title") ?? "").trim(), detail: String(f.get("detail") ?? "").trim(), audience, projectId: projectId || undefined, createdAt: new Date().toISOString(), helpers: [], closed: false };
    update((s) => addLog({
      ...s,
      projects: projectId ? s.projects.map((p) => (p.id === projectId ? { ...p, visibility: "Public" } : p)) : s.projects,
      posts: [post, ...s.posts],
    }, account.email, `Entraide : ${post.title}`));
    form.reset(); setAudience([]); setTab("mine"); notify(audience.length ? tr("helpSentToFields") : tr("helpSentToEveryone"));
  }
  function raiseHand(p: HelpPost) {
    if (p.helpers.some((h) => h.id === account.id)) return;
    update((s) => addLog({ ...s, posts: s.posts.map((x) => (x.id === p.id ? { ...x, helpers: [...x.helpers, { id: account.id, name: account.name, at: new Date().toISOString() }] } : x)) }, account.email, `Aide proposée : ${p.title}`));
    notify(tr("helpAuthorNotified"));
  }
  function write(_p: HelpPost, otherId: string) {
    const r = ensureDirectThread(shared, account.id, otherId);
    const created = r.shared !== shared ? r.shared.threads[0] : undefined;
    if (created) {
      update((s) => {
        const exists = s.threads.some((t) => t.kind === "direct" && t.memberIds.length === 2 && t.memberIds.includes(account.id) && t.memberIds.includes(otherId));
        return exists ? s : { ...s, threads: [created, ...s.threads] };
      });
    }
    onNavigate("messages", r.threadId);
  }
  function close(p: HelpPost) {
    update((s) => ({ ...s, posts: s.posts.map((x) => (x.id === p.id ? { ...x, closed: !x.closed } : x)) }));
  }

  return (<>
    <Heading eyebrow={`Student World AI · ${tr("helpTitle")}`} title={tr("helpTitle")} description={tr("helpDescription")} />
    <section className="card"><p className="eyebrow">{tr("helpNewRequest")}</p><h2>{tr("helpWhatDoYouNeed")}</h2>
      <form className="form-stack" onSubmit={publish}>
        <Field label={tr("helpTitleField")}><input name="title" required maxLength={140} /></Field>
        <Field label={tr("helpDetails")}><textarea name="detail" rows={3} maxLength={800} required /></Field>
        {mineProjects.length > 0 && <Field label={tr("helpRelatedProject")}><select name="project" defaultValue=""><option value="">{tr("helpNoProject")}</option>{mineProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <AudiencePicker value={audience} onChange={setAudience} myField={field} />
        <div><Btn type="submit">{tr("helpSendRequest")}</Btn></div>
      </form></section>
    <div className="filter-row">{([["forme", tr("helpForMe")], ["mine", tr("helpMyRequests")], ["all", tr("helpAllRequests")]] as const).map(([k, label]) => <button key={k} type="button" className={`chip-button ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>{label}</button>)}</div>
    {list.length ? <div className="record-list">{list.map((p) => {
      const mine = p.authorId === account.id; const project = shared.projects.find((x) => x.id === p.projectId);
      return (<article className={`record-card help-card ${p.closed ? "is-closed" : ""}`} key={p.id}>
        <span className="record-icon"><Sym>volunteer_activism</Sym></span>
        <div className="record-details"><h3>{p.title}</h3><p>{p.authorName}{p.authorField ? ` · ${fieldLabel(p.authorField)}` : ""} · {dateLabel(p.createdAt, language)}</p><p>{p.detail}</p>
          <p className="chip-line">{p.audience.length ? p.audience.map((a) => <Badge key={a}>{fieldLabel(a)}</Badge>) : <Badge tone="ok">{tr("audienceEveryone")}</Badge>}{p.closed && <Badge tone="neutral">{tr("helpClosed")}</Badge>}</p>
          {project && <p><button type="button" className="text-button" onClick={() => onNavigate("espace-travail", project.id)}>{tr("helpOpenProject").replace("{name}", project.name)} →</button></p>}
          {p.helpers.length > 0 && <p className="muted small">{tr("helpCanHelp")}: {p.helpers.map((h) => h.name).join(", ")}</p>}</div>
        <div className="record-actions">
          {!mine && !p.closed && <Btn onClick={() => raiseHand(p)} disabled={p.helpers.some((h) => h.id === account.id)}>{p.helpers.some((h) => h.id === account.id) ? tr("helpHandRaised") : tr("helpICanHelp")}</Btn>}
          {!mine && <Btn kind="secondary" onClick={() => write(p, p.authorId)}>{tr("helpWrite")}</Btn>}
          {mine && p.helpers.map((h) => <Btn key={h.id} kind="secondary" onClick={() => write(p, h.id)}>{tr("helpWriteTo").replace("{name}", h.name)}</Btn>)}
          {mine && <Btn kind="quiet" onClick={() => close(p)}>{p.closed ? tr("helpReopen") : tr("helpClose")}</Btn>}
        </div></article>);
    })}</div> : <section className="card"><Empty icon="volunteer_activism" title={tr("helpNoRequests")} text={tab === "forme" ? tr("helpNoRequestsForField") : tr("helpNothingYet")} /></section>}
    <Notice>{tr("helpAudienceNote")}</Notice>
  </>);
}
