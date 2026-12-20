import { useState } from "react";
import { postVisible } from "./Entraide";
import { prefsOf } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { AppData, PageId } from "./types";
import { Btn, Empty, Heading, Sym, dateLabel } from "./ui";

type Item = { id: string; at: string; icon: string; title: string; text: string; page: PageId; context?: string };
const key = (id: string) => `student-world-ai.notifread.${id}`;
const DAY = 864e5;

export default function StudentNotifications({ account, shared, data, onNavigate }: { account: Account; shared: Shared; data: AppData; onNavigate: (p: PageId, ctx?: string) => void }) {
  const prefs = prefsOf(account);
  const field = account.student?.field ?? "";
  const [read, setRead] = useState<string[]>(() => { try { return JSON.parse(window.localStorage.getItem(key(account.id)) ?? "[]") as string[]; } catch { return []; } });
  const items: Item[] = [];
  if (prefs.notifyOffers) {
    data.applications.forEach((a) => {
      if (!a.deadline || a.status === "Acceptée" || a.status === "Refusée") return;
      const left = Math.ceil((new Date(`${a.deadline}T12:00:00`).getTime() - Date.now()) / DAY);
      if (left >= 0 && left <= 7) items.push({ id: `dl-${a.id}`, at: new Date().toISOString(), icon: "event", title: left === 0 ? "Date limite aujourd’hui" : `Date limite dans ${left} jour(s)`, text: a.title, page: "suivi-candidatures" });
    });
    shared.verified.filter((v) => Date.now() - new Date(v.verifiedAt).getTime() < 14 * DAY).slice(0, 5).forEach((v) => items.push({ id: `offer-${v.id}`, at: v.verifiedAt, icon: "verified", title: "Nouvelle offre vérifiée", text: v.title, page: "detail-offre", context: v.id }));
  }
  if (prefs.notifyHelp) {
    shared.posts.filter((p) => p.authorId !== account.id && !p.closed && postVisible(p, account.id, field) && Date.now() - new Date(p.createdAt).getTime() < 14 * DAY).forEach((p) => items.push({ id: `post-${p.id}`, at: p.createdAt, icon: "volunteer_activism", title: "Une demande d’entraide te concerne", text: `${p.authorName} : ${p.title}`, page: "communaute" }));
    shared.posts.filter((p) => p.authorId === account.id).forEach((p) => p.helpers.forEach((h) => items.push({ id: `helper-${p.id}-${h.id}`, at: h.at, icon: "front_hand", title: `${h.name} peut t’aider`, text: p.title, page: "communaute" })));
  }
  if (prefs.notifyMessages) {
    shared.threads.filter((t) => t.memberIds.includes(account.id)).forEach((t) => {
      const last = t.messages.at(-1);
      if (last && last.authorId !== account.id && last.at > (t.reads[account.id] ?? "")) items.push({ id: `msg-${t.id}-${last.id}`, at: last.at, icon: "chat", title: `Nouveau message de ${shared.accounts.find((a) => a.id === last.authorId)?.name ?? "quelqu’un"}`, text: last.text.slice(0, 90), page: "messages", context: t.id });
    });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  const unread = items.filter((i) => !read.includes(i.id)).length;
  function mark(ids: string[]) {
    const next = Array.from(new Set([...read, ...ids]));
    setRead(next);
    try { window.localStorage.setItem(key(account.id), JSON.stringify(next)); } catch { /* ignoré */ }
  }
  return (<>
    <Heading eyebrow="Student World AI · Notifications" title="Notifications" description={unread ? `${unread} non lue(s).` : "Tu es à jour."} action={unread ? <Btn kind="secondary" onClick={() => mark(items.map((i) => i.id))}>Tout marquer comme lu</Btn> : undefined} />
    {items.length ? <div className="record-list">{items.map((i) => (
      <article className={`record-card notif ${read.includes(i.id) ? "" : "unread"}`} key={i.id}>
        <span className="record-icon"><Sym>{i.icon}</Sym></span>
        <div className="record-details"><h3>{i.title}</h3><p>{i.text}</p><p className="muted small">{dateLabel(i.at)}</p></div>
        <div className="record-actions"><Btn kind="secondary" onClick={() => { mark([i.id]); onNavigate(i.page, i.context); }}>Ouvrir</Btn></div>
      </article>))}</div> : <section className="card"><Empty icon="notifications" title="Rien de nouveau" text="Les échéances, les demandes d’entraide qui te concernent et les messages apparaîtront ici." /></section>}
  </>);
}
