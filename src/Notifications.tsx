import { useEffect, useState } from "react";
import { postVisible } from "./Entraide";
import { prefsOf } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { AppData, PageId } from "./types";
import { Btn, Empty, Heading, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

type Item = { id: string; at: string; icon: string; title: string; text: string; page: PageId; context?: string };
const key = (id: string) => `student-world-ai.notifread.${id}`;
const DAY = 864e5;

// Play custom notification sound using Web Audio API
function playNotificationSound() {
  try {
    const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Audio context not allowed or supported
  }
}

export default function StudentNotifications({ account, shared, data, onNavigate }: { account: Account; shared: Shared; data: AppData; onNavigate: (p: PageId, ctx?: string) => void }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const prefs = prefsOf(account);
  const field = account.student?.field ?? "";
  const [read, setRead] = useState<string[]>(() => { try { return JSON.parse(window.localStorage.getItem(key(account.id)) ?? "[]") as string[]; } catch { return []; } });

  // Request browser notification permission periodically / on mount
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        const timer = setTimeout(() => {
          Notification.requestPermission().then((perm) => {
            if (perm === "granted") {
              new Notification("Student World AI", {
                body: tr("notifPermissionGranted") || "Notifications activées avec succès !",
              });
            }
          });
        }, 2000);
        return () => clearTimeout(timer);
      }
    }
  }, [tr]);

  const items: Item[] = [];
  if (prefs.notifyOffers) {
    data.applications.forEach((a) => {
      if (!a.deadline || a.status === "Acceptée" || a.status === "Refusée") return;
      const left = Math.ceil((new Date(`${a.deadline}T12:00:00`).getTime() - Date.now()) / DAY);
      if (left >= 0 && left <= 7) items.push({ id: `dl-${a.id}`, at: new Date().toISOString(), icon: "event", title: left === 0 ? tr("notifDeadlineToday") : tr(left === 1 ? "notifDeadlineOneDay" : "notifDeadlineDays").replace("{count}", String(left)), text: a.title, page: "suivi-candidatures" });
    });
    shared.verified.filter((v) => Date.now() - new Date(v.verifiedAt).getTime() < 14 * DAY).slice(0, 5).forEach((v) => items.push({ id: `offer-${v.id}`, at: v.verifiedAt, icon: "verified", title: tr("notifNewVerifiedOffer"), text: v.title, page: "detail-offre", context: v.id }));
  }
  if (prefs.notifyHelp) {
    shared.posts.filter((p) => p.authorId !== account.id && !p.closed && postVisible(p, account.id, field) && Date.now() - new Date(p.createdAt).getTime() < 14 * DAY).forEach((p) => items.push({ id: `post-${p.id}`, at: p.createdAt, icon: "volunteer_activism", title: tr("notifHelpRequest"), text: `${p.authorName} : ${p.title}`, page: "communaute" }));
    shared.posts.filter((p) => p.authorId === account.id).forEach((p) => p.helpers.forEach((h) => items.push({ id: `helper-${p.id}-${h.id}`, at: h.at, icon: "front_hand", title: tr("notifCanHelp").replace("{name}", h.name), text: p.title, page: "communaute" })));
  }
  if (prefs.notifyMessages) {
    shared.threads.filter((t) => t.memberIds.includes(account.id)).forEach((t) => {
      const last = t.messages.at(-1);
      if (last && last.authorId !== account.id && last.at > (t.reads[account.id] ?? "")) items.push({ id: `msg-${t.id}-${last.id}`, at: last.at, icon: "chat", title: tr("notifNewMessage").replace("{name}", shared.accounts.find((a) => a.id === last.authorId)?.name ?? tr("notifSomeone")), text: last.text.slice(0, 90), page: "messages", context: t.id });
    });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  const unread = items.filter((i) => !read.includes(i.id)).length;

  // Play sound when new unread items appear
  useEffect(() => {
    if (unread > 0) {
      playNotificationSound();
    }
  }, [unread]);

  function mark(ids: string[]) {
    const next = Array.from(new Set([...read, ...ids]));
    setRead(next);
    try { window.localStorage.setItem(key(account.id), JSON.stringify(next)); } catch { /* ignoré */ }
  }

  function requestPushPermission() {
    if (typeof window !== "undefined" && "Notification" in window) {
      Notification.requestPermission().then((perm) => {
        if (perm === "granted") {
          new Notification("Student World AI", {
            body: language === "fr" ? "Merci ! Les notifications sont activées." : "Thank you! Notifications enabled.",
          });
        }
      });
    }
  }

  return (<>
    <Heading eyebrow={`Student World AI · ${tr("notifications")}`} title={tr("notifications")} description={unread ? tr("notifUnreadCount").replace("{count}", String(unread)) : tr("notifUpToDate")} action={unread ? <Btn kind="secondary" onClick={() => mark(items.map((i) => i.id))}>{tr("notifMarkAllRead")}</Btn> : undefined} />
    
    {typeof window !== "undefined" && "Notification" in window && Notification.permission !== "granted" && (
      <section className="card" style={{ background: "var(--surface-subtle, #f8fafc)", border: "1px dashed var(--border, #cbd5e1)", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1rem" }}>
              {language === "fr" ? "🔔 Active les notifications push" : "🔔 Enable push notifications"}
            </h3>
            <p className="muted small" style={{ margin: "0.25rem 0 0 0" }}>
              {language === "fr"
                ? "Reçois des alertes sonores et des rappels instantanés même lorsque tu navigues sur d'autres onglets."
                : "Receive sound alerts and instant reminders even when browsing other tabs."}
            </p>
          </div>
          <Btn kind="primary" onClick={requestPushPermission}>
            {language === "fr" ? "Activer maintenant" : "Enable now"}
          </Btn>
        </div>
      </section>
    )}

    {items.length ? <div className="record-list">{items.map((i) => (
      <article className={`record-card notif ${read.includes(i.id) ? "" : "unread"}`} key={i.id}>
        <span className="record-icon"><Sym>{i.icon}</Sym></span>
        <div className="record-details"><h3>{i.title}</h3><p>{i.text}</p><p className="muted small">{dateLabel(i.at, language)}</p></div>
        <div className="record-actions"><Btn kind="secondary" onClick={() => { mark([i.id]); onNavigate(i.page, i.context); }}>{tr("notifOpen")}</Btn></div>
      </article>))}</div> : <section className="card"><Empty icon="notifications" title={tr("notifNothingNew")} text={tr("notifEmptyDescription")} /></section>}
  </>);
}
