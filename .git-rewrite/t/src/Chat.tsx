import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ensureDirectThread, makeId, statsFor, totalPoints } from "./accounts";
import type { Account, Thread } from "./accounts";
import type { SpaceProps } from "./OrgSpace";
import { Avatar, Btn, Empty, Field, Heading, Modal, Sym } from "./ui";

const roleLabel = (a: Account) => (a.role === "student" ? "Étudiant" : a.role === "organization" ? "Organisation" : "Équipe");
const time = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ChatPage({ account, shared, update, notify, context, onNavigate }: SpaceProps & { context: string }) {
  const [openId, setOpenId] = useState(context);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const mine = shared.threads.filter((t) => t.memberIds.includes(account.id)).sort((a, b) => (b.messages.at(-1)?.at ?? b.createdAt).localeCompare(a.messages.at(-1)?.at ?? a.createdAt));
  const open = mine.find((t) => t.id === openId) ?? null;
  const others = shared.accounts.filter((a) => a.id !== account.id && a.status === "Actif");
  const nameOf = (id: string) => shared.accounts.find((a) => a.id === id)?.name ?? "Utilisateur supprimé";
  const titleOf = (t: Thread) => (t.kind === "group" ? t.name : nameOf(t.memberIds.find((m) => m !== account.id) ?? ""));
  const found = search.trim() ? others.filter((a) => `${a.name} ${a.email}`.toLowerCase().includes(search.toLowerCase())).slice(0, 6) : [];

  useEffect(() => { if (context) setOpenId(context); }, [context]);
  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ block: "end" });
    if ((open.reads[account.id] ?? "") < (open.messages.at(-1)?.at ?? "")) {
      update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === open.id ? { ...t, reads: { ...t.reads, [account.id]: new Date().toISOString() } } : t)) }));
    }
  }, [open?.id, open?.messages.length]);

  function startWith(otherId: string) {
    let id = "";
    update((s) => { const r = ensureDirectThread(s, account.id, otherId); id = r.threadId; return r.shared; });
    window.setTimeout(() => { setOpenId(id); setSearch(""); }, 0);
  }
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!open) return;
    const form = e.currentTarget; const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text) return;
    const now = new Date().toISOString();
    update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === open.id ? { ...t, messages: [...t.messages, { id: makeId(), authorId: account.id, text, at: now }], reads: { ...t.reads, [account.id]: now } } : t)) }));
    form.reset();
  }
  function createGroup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name || members.length === 0) { notify("Donne un nom et ajoute au moins une personne."); return; }
    const t: Thread = { id: makeId(), kind: "group", name, memberIds: [account.id, ...members], createdBy: account.id, createdAt: new Date().toISOString(), messages: [], reads: {} };
    update((s) => ({ ...s, threads: [t, ...s.threads] }));
    setGroup(false); setMembers([]); setOpenId(t.id); notify("Groupe créé.");
  }

  return (<>
    <Heading eyebrow="Student World AI · Messages" title="Messages" description="Écris à n’importe qui sur la plateforme, ou crée un groupe d’étude." action={<Btn onClick={() => setGroup(true)}>Nouveau groupe</Btn>} />
    <div className={`chat ${open ? "has-open" : ""}`}>
      <aside className="chat-list">
        <input type="search" placeholder="Rechercher une personne" aria-label="Rechercher une personne" value={search} onChange={(e) => setSearch(e.target.value)} />
        {found.length > 0 && <div className="chat-found">{found.map((a) => <button type="button" key={a.id} onClick={() => startWith(a.id)}><Avatar name={a.name} photo={a.photo} size={34} /><span><strong>{a.name}</strong><small>{roleLabel(a)}</small></span></button>)}</div>}
        {mine.length ? mine.map((t) => {
          const last = t.messages.at(-1); const unread = t.messages.some((m) => m.authorId !== account.id && m.at > (t.reads[account.id] ?? ""));
          return <button type="button" key={t.id} className={`chat-item ${t.id === openId ? "on" : ""}`} onClick={() => setOpenId(t.id)}>
            <span className="avatar" style={{ width: 38, height: 38 }}>{t.kind === "group" ? <Sym>groups</Sym> : titleOf(t).slice(0, 1).toUpperCase()}</span>
            <span className="chat-item-text"><strong>{titleOf(t)}</strong><small>{last ? last.text : "Nouvelle conversation"}</small></span>{unread && <i className="dot" aria-label="Non lu" />}</button>;
        }) : <p className="muted small">Aucune conversation. Cherche une personne pour écrire.</p>}
      </aside>
      <section className="chat-pane">
        {open ? (<>
          <header className="chat-head"><button type="button" className="icon-button chat-back" aria-label="Retour" onClick={() => setOpenId("")}>←</button><div><strong>{titleOf(open)}</strong><small>{open.kind === "group" ? `${open.memberIds.length} membres` : roleLabel(shared.accounts.find((a) => a.id === open.memberIds.find((m) => m !== account.id)) ?? account)}</small></div></header>
          {open.kind === "group" && <div className="chat-members">{open.memberIds.map((id) => { const a = shared.accounts.find((x) => x.id === id); return a ? <span key={id} className="member-chip"><Avatar name={a.name} photo={a.photo} size={22} />{a.name}{a.role === "student" && <b>{totalPoints(statsFor(shared, a))} pts</b>}</span> : null; })}</div>}
          <div className="chat-messages">{open.messages.length ? open.messages.map((m) => <div key={m.id} className={`bubble ${m.authorId === account.id ? "me" : ""}`}>{open.kind === "group" && m.authorId !== account.id && <small>{nameOf(m.authorId)}</small>}<p>{m.text}</p><time>{time(m.at)}</time></div>) : <p className="muted center">Dis bonjour !</p>}<div ref={endRef} /></div>
          <form className="chat-input" onSubmit={send}><input name="text" placeholder="Écris un message" aria-label="Message" autoComplete="off" maxLength={1000} /><Btn type="submit">Envoyer</Btn></form>
        </>) : <Empty icon="chat" title="Choisis une conversation" text="Tu peux écrire aux étudiants, aux organisations et à l’équipe d’administration." action={<Btn kind="secondary" onClick={() => onNavigate("communaute")}>Voir l’entraide</Btn>} />}
      </section>
    </div>
    {group && <Modal title="Nouveau groupe d’étude" onClose={() => setGroup(false)}>
      <form className="form-stack" onSubmit={createGroup}>
        <Field label="Nom du groupe"><input name="name" required maxLength={80} placeholder="Ex. Révisions de réseaux" /></Field>
        <Field label="Ajouter des membres"><input type="search" value={groupSearch} onChange={(e) => setGroupSearch(e.target.value)} placeholder="Rechercher une personne" /></Field>
        <div className="audience-list">{others.filter((a) => `${a.name} ${a.email}`.toLowerCase().includes(groupSearch.toLowerCase())).slice(0, 30).map((a) => <label key={a.id}><input type="checkbox" checked={members.includes(a.id)} onChange={(e) => setMembers(e.target.checked ? [...members, a.id] : members.filter((x) => x !== a.id))} />{a.name} <small>{roleLabel(a)}</small></label>)}</div>
        <div><Btn type="submit">Créer le groupe</Btn></div></form></Modal>}
  </>);
}
