import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ensureDirectThread, makeId } from "./accounts";
import type { Account, ChatAttachment, ChatMessage, Thread } from "./accounts";
import type { SpaceProps } from "./OrgSpace";
import { Avatar, Btn, Empty, Heading, Modal, Sym } from "./ui";
import { backendRequest } from "./backendApi";

const roleLabel = (a: Account) => (a.role === "student" ? "Étudiant" : a.role === "organization" ? "Organisation" : "Équipe");
const time = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ChatPage({ account, shared, update, notify, context, onNavigate }: SpaceProps & { context: string }) {
  const [openId, setOpenId] = useState(context);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedMessages, setSelectedMessages] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const mine = shared.threads.filter((t) => t.memberIds.includes(account.id)).sort((a, b) => (b.messages.at(-1)?.at ?? b.createdAt).localeCompare(a.messages.at(-1)?.at ?? a.createdAt));
  const open = mine.find((t) => t.id === openId) ?? null;
  const others = shared.accounts.filter((a) => a.id !== account.id && a.status === "Actif");
  const nameOf = (id: string) => shared.accounts.find((a) => a.id === id)?.name ?? "Utilisateur supprimé";
  const titleOf = (t: Thread) => (t.kind === "group" ? t.name : nameOf(t.memberIds.find((m) => m !== account.id) ?? ""));
  const found = search.trim() ? others.filter((a) => `${a.name} ${a.email}`.toLowerCase().includes(search.toLowerCase())).slice(0, 6) : [];

  useEffect(() => { if (context) setOpenId(context); }, [context]);
  useEffect(() => { setSelectedFile(null); setViewOnce(false); setSelectedMessages(new Set()); setEditingId(null); setEditValue(""); }, [openId]);
  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ block: "end" });
    if ((open.reads[account.id] ?? "") < (open.messages.at(-1)?.at ?? "")) {
      update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === open.id ? { ...t, reads: { ...t.reads, [account.id]: new Date().toISOString() } } : t)) }));
    }
  }, [open?.id, open?.messages.length]);

  function startWith(otherId: string) {
    const r = ensureDirectThread(shared, account.id, otherId);
    const created = r.shared !== shared ? r.shared.threads[0] : undefined;
    if (created) {
      update((s) => {
        const exists = s.threads.some((t) => t.kind === "direct" && t.memberIds.length === 2 && t.memberIds.includes(account.id) && t.memberIds.includes(otherId));
        return exists ? s : { ...s, threads: [created, ...s.threads] };
      });
    }
    setOpenId(r.threadId);
    setSearch("");
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!open || sending) return;
    const form = e.currentTarget; const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text && !selectedFile) return;
    const now = new Date().toISOString();
    setSending(true);
    try {
      let attachment: ChatAttachment | undefined;
      const messageId = makeId();
      if (selectedFile) {
        if (selectedFile.size > 20 * 1024 * 1024) throw new Error("Une pièce jointe de chat ne peut pas dépasser 20 Mo.");
        const formData = new FormData();
        formData.append("threadId", open.id);
        formData.append("messageId", messageId);
        formData.append("file", selectedFile);
        formData.append("viewOnce", String(viewOnce));
        const upload = await backendRequest<{ expiresAt: string }>("/api/chat/attachments/upload", formData);
        attachment = { id: messageId, name: selectedFile.name, contentType: selectedFile.type || "application/octet-stream", size: selectedFile.size, expiresAt: upload.expiresAt, viewOnce };
      }
      const message: ChatMessage = { id: messageId, authorId: account.id, text, at: now, ...(attachment ? { attachment } : {}), readBy: [] };
      update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === open.id ? { ...t, messages: [...t.messages, message], reads: { ...t.reads, [account.id]: now } } : t)) }));
      form.reset();
      setSelectedFile(null);
      setViewOnce(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Le message ou le fichier n’a pas pu être envoyé.");
    } finally {
      setSending(false);
    }
  }

  async function openAttachment(threadId: string, message: ChatMessage) {
    const attachment = message.attachment;
    if (!attachment) return;
    if (Date.parse(attachment.expiresAt) <= Date.now()) {
      notify("Cette pièce jointe a expiré après 24 heures.");
      return;
    }
    try {
      const result = await backendRequest<{ url: string }>(`/api/chat/attachments/${encodeURIComponent(threadId)}/${encodeURIComponent(message.id)}/download-url`);
      setAttachmentUrls((current) => ({ ...current, [message.id]: result.url }));
      if (attachment.viewOnce) {
        update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: t.messages.map((m) => m.id === message.id && m.attachment ? { ...m, attachment: { ...m.attachment, expiresAt: new Date(0).toISOString() } } : m) } : t)) }));
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Cette pièce jointe n’a pas pu être ouverte.");
    }
  }
  function toggleSelect(message: ChatMessage) {
    if (message.authorId !== account.id) return;
    const next = new Set(selectedMessages);
    if (next.has(message.id)) next.delete(message.id); else next.add(message.id);
    setSelectedMessages(next);
  }

  function deleteMessages(ids: string[]) {
    const allowed = new Set(
      (open?.messages ?? []).filter((m) => m.authorId === account.id && ids.includes(m.id)).map((m) => m.id),
    );
    if (!allowed.size) { setSelectedMessages(new Set()); return; }
    update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === openId ? { ...t, messages: t.messages.filter((m) => !allowed.has(m.id)) } : t)) }));
    setSelectedMessages(new Set());
  }

  function editMessage(id: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed) { notify("Le message ne peut pas être vide."); return; }
    update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === openId ? { ...t, messages: t.messages.map((m) => m.id === id && m.authorId === account.id ? { ...m, text: trimmed } : m) } : t)) }));
    setEditingId(null);
    setEditValue("");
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
    <div className={`chat-container ${open ? "has-open" : ""}`}>
      <aside className="chat-sidebar">
        <div className="chat-search">
          <Sym>search</Sym>
          <input type="search" placeholder="Rechercher..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {found.length > 0 && <div className="chat-found">{found.map((a) => <button type="button" key={a.id} className="chat-item" onClick={() => startWith(a.id)}><Avatar name={a.name} photo={a.photo} size={34} /><span className="chat-item-text"><strong>{a.name}</strong><small>{roleLabel(a)}</small></span></button>)}</div>}
        <div className="chat-list">
          {mine.length ? mine.map((t) => {
            const last = t.messages.at(-1); const unread = t.messages.some((m) => m.authorId !== account.id && m.at > (t.reads[account.id] ?? ""));
            return <button type="button" key={t.id} className={`chat-item ${t.id === openId ? "on" : ""}`} onClick={() => setOpenId(t.id)}>
              <span className="avatar" style={{ width: 38, height: 38, display: 'grid', placeItems: 'center', borderRadius: '10px', background: '#edf3e6', color: 'var(--green)' }}>{t.kind === "group" ? <Sym>groups</Sym> : titleOf(t).slice(0, 1).toUpperCase()}</span>
              <span className="chat-item-text"><strong>{titleOf(t)}</strong><small>{last ? last.text || (last.attachment ? <><Sym>attach_file</Sym> {last.attachment.name}</> : "") : "Nouvelle conversation"}</small></span>{unread && <i className="dot" aria-label="Non lu" />}</button>;
          }) : <p className="muted small">Aucune conversation.</p>}
        </div>
      </aside>
      <section className="chat-pane">
        {open ? (<>
          <header className="chat-head"><button type="button" className="icon-button chat-back" aria-label="Retour" onClick={() => setOpenId("")}><Sym>arrow_back</Sym></button><div><strong>{titleOf(open)}</strong><small>{open.kind === "group" ? `${open.memberIds.length} membres` : roleLabel(shared.accounts.find((a) => a.id === open.memberIds.find((m) => m !== account.id)) ?? account)}</small></div></header>
          <div className="chat-messages">{open.messages.length ? open.messages.map((m) => {
            const attachment = m.attachment;
            const url = attachmentUrls[m.id];
            const expired = attachment ? Date.parse(attachment.expiresAt) <= Date.now() : false;
            const isSelected = selectedMessages.has(m.id);
            return <div key={m.id} className={`bubble ${m.authorId === account.id ? "me" : ""} ${isSelected ? "selected" : ""}`} onClick={() => toggleSelect(m)}>
              {open.kind === "group" && m.authorId !== account.id && <small>{nameOf(m.authorId)}</small>}
              {editingId === m.id ? (
                <div className="edit-box" onClick={(e) => e.stopPropagation()}><textarea value={editValue} onChange={(e) => setEditValue(e.target.value)} maxLength={1000} /><div className="record-actions"><Btn onClick={() => editMessage(m.id, editValue)}>OK</Btn><Btn kind="quiet" onClick={() => { setEditingId(null); setEditValue(""); }}>Annuler</Btn></div></div>
              ) : (
                <>
                  {m.text && <p>{m.text}</p>}
                  {attachment && !expired && <div className="chat-attachment" onClick={(e) => e.stopPropagation()}>
                    {url && attachment.contentType.startsWith("image/") ?
                      <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.name} /><small>{attachment.name}</small></a> :
                      url ? <a href={url} target="_blank" rel="noreferrer" download={attachment.name}>{attachment.name} · Ouvrir</a> :
                      <button type="button" onClick={() => { void openAttachment(open.id, m); }}>{attachment.contentType.startsWith("image/") ? "Afficher la photo" : `Ouvrir ${attachment.name}`}</button>}
                  </div>}
                </>
              )}
              <div className="bubble-actions" onClick={(e) => e.stopPropagation()}>
                {m.authorId === account.id && !editingId && <><button type="button" onClick={() => { setEditingId(m.id); setEditValue(m.text); }}>Modifier</button><button type="button" onClick={() => deleteMessages([m.id])}>Supprimer</button></>}
                <button type="button" onClick={() => {
                  if (!navigator.clipboard?.writeText) { notify("Impossible de copier le message."); return; }
                  void navigator.clipboard.writeText(m.text).then(() => notify("Message copié.")).catch(() => notify("Impossible de copier le message."));
                }}>Copier</button>
              </div>
              <time>{time(m.at)}</time>
            </div>;
          }) : <p className="muted center">Dis bonjour !</p>}<div ref={endRef} /></div>
          {selectedMessages.size > 0 && <div className="chat-toolbar"><Btn onClick={() => deleteMessages(Array.from(selectedMessages))}>Supprimer ({selectedMessages.size})</Btn><Btn onClick={() => setSelectedMessages(new Set())}>Annuler</Btn></div>}
          {selectedFile && <div className="chat-file-pending"><span><Sym>attach_file</Sym>{selectedFile.name}</span><label><input type="checkbox" checked={viewOnce} onChange={(e) => setViewOnce(e.target.checked)} /> Vue unique</label><button type="button" onClick={() => { setSelectedFile(null); setViewOnce(false); }} aria-label="Retirer la pièce jointe">×</button></div>}
          <form className="chat-input" onSubmit={(event) => { void send(event); }}>
            <textarea name="text" placeholder="Écris un message…" aria-label="Message" autoComplete="off" maxLength={1000} rows={1} disabled={sending} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            <label className="icon-button chat-attach" title="Joindre un fichier" aria-label="Joindre un fichier"><Sym>attach_file</Sym><input className="cache" type="file" onChange={(event) => { setSelectedFile(event.target.files?.[0] ?? null); event.target.value = ""; }} /></label>
            <Btn type="submit" disabled={sending}>{sending ? "Envoi…" : "Envoyer"}</Btn>
          </form>
        </>) : <Empty icon="chat" title="Choisis une conversation" text="Tu peux écrire aux étudiants, aux organisations et à l’équipe d’administration." action={<Btn kind="secondary" onClick={() => onNavigate("communaute")}>Voir l’entraide</Btn>} />}
      </section>
    </div>
    {group && <Modal title="Nouveau groupe d’étude" onClose={() => setGroup(false)}>
      <form className="form-stack" onSubmit={createGroup}>
        <div className="field"><label>Nom du groupe</label><input name="name" required maxLength={80} placeholder="Ex. Révisions de réseaux" /></div>
        <div className="field"><label>Ajouter des membres</label><input type="search" value={groupSearch} onChange={(e) => setGroupSearch(e.target.value)} placeholder="Rechercher une personne" /></div>
        <div className="audience-list">{others.filter((a) => `${a.name} ${a.email}`.toLowerCase().includes(groupSearch.toLowerCase())).slice(0, 30).map((a) => <label key={a.id}><input type="checkbox" checked={members.includes(a.id)} onChange={(e) => setMembers(e.target.checked ? [...members, a.id] : members.filter((x) => x !== a.id))} />{a.name} <small>{roleLabel(a)}</small></label>)}</div>
        <div><Btn type="submit">Créer le groupe</Btn></div></form></Modal>}
  </>);
}
