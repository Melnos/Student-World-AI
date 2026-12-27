import { postVisible } from "./Entraide";
import { isDeadlineExpired, prefsOf } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { AppData, PageId } from "./types";
import { t } from "./i18n";

export type NotificationItem = {
  id: string;
  at: string;
  icon: string;
  title: string;
  text: string;
  page: PageId;
  context?: string;
};

const DAY = 864e5;
export const NOTIF_READ_KEY = (id: string) => `student-world-ai.notifread.${id}`;

export function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Browser autoplay policy blocked Web Audio
  }
}

export function buildAccountNotifications(
  account: Account,
  shared: Shared,
  data: AppData,
  language: "fr" | "en",
): NotificationItem[] {
  const tr = (key: string) => t(key, language);
  const prefs = prefsOf(account);
  const items: NotificationItem[] = [];

  if (prefs.notifyMessages) {
    shared.threads
      .filter((th) => th.memberIds.includes(account.id))
      .forEach((th) => {
        const last = th.messages.at(-1);
        if (last && last.authorId !== account.id && last.at > (th.reads[account.id] ?? "")) {
          const sender = shared.accounts.find((a) => a.id === last.authorId)?.name ?? tr("notifSomeone");
          items.push({
            id: `msg-${th.id}-${last.id}`,
            at: last.at,
            icon: "chat",
            title: tr("notifNewMessage").replace("{name}", sender),
            text: last.viewOnce ? (language === "fr" ? "Message à vue unique" : "View-once message") : (last.text || last.attachment?.name || "").slice(0, 90),
            page: "messages",
            context: th.id,
          });
        }
      });
  }

  if (account.role !== "student") {
    items.sort((a, b) => b.at.localeCompare(a.at));
    return items;
  }

  const field = account.student?.field ?? "";
  if (prefs.notifyOffers) {
    data.applications.forEach((a) => {
      if (!a.deadline || a.status === "Acceptée" || a.status === "Refusée") return;
      const left = Math.ceil((new Date(`${a.deadline}T12:00:00`).getTime() - Date.now()) / DAY);
      if (left >= 0 && left <= 7) {
        items.push({
          id: `dl-${a.id}`,
          at: new Date().toISOString(),
          icon: "event",
          title: left === 0 ? tr("notifDeadlineToday") : tr(left === 1 ? "notifDeadlineOneDay" : "notifDeadlineDays").replace("{count}", String(left)),
          text: a.title,
          page: "suivi-candidatures",
        });
      }
    });
    shared.verified
      .filter((v) => !isDeadlineExpired(v.deadline) && Date.now() - new Date(v.verifiedAt).getTime() < 14 * DAY)
      .slice(0, 5)
      .forEach((v) =>
        items.push({
          id: `offer-${v.id}`,
          at: v.verifiedAt,
          icon: "verified",
          title: tr("notifNewVerifiedOffer"),
          text: v.title,
          page: "detail-offre",
          context: v.id,
        }),
      );
  }

  if (prefs.notifyHelp) {
    shared.posts
      .filter((p) => p.authorId !== account.id && !p.closed && postVisible(p, account.id, field) && Date.now() - new Date(p.createdAt).getTime() < 14 * DAY)
      .forEach((p) =>
        items.push({
          id: `post-${p.id}`,
          at: p.createdAt,
          icon: "volunteer_activism",
          title: tr("notifHelpRequest"),
          text: `${p.authorName} : ${p.title}`,
          page: "communaute",
        }),
      );
    shared.posts
      .filter((p) => p.authorId === account.id)
      .forEach((p) =>
        p.helpers.forEach((h) =>
          items.push({
            id: `helper-${p.id}-${h.id}`,
            at: h.at,
            icon: "front_hand",
            title: tr("notifCanHelp").replace("{name}", h.name),
            text: p.title,
            page: "communaute",
          }),
        ),
      );
  }

  (data.studySchedule ?? []).forEach((s) => {
    if (s.mastery === "maitrise" && s.kind !== "Contrôle" && s.kind !== "Examen") return;
    const isTest = s.kind === "Contrôle" || s.kind === "Examen";
    const title = s.mastery === "non-compris"
      ? (language === "fr" ? `À retravailler : ${s.subject}` : `Needs review: ${s.subject}`)
      : isTest
        ? (language === "fr" ? `${s.kind} à préparer (${s.dayOrDate || "semaine"})` : `${s.kind} to prepare`)
        : (language === "fr" ? `Révision programmée : ${s.subject}` : `Revision scheduled: ${s.subject}`);
    items.push({
      id: `study-${s.id}`,
      at: s.createdAt,
      icon: s.mastery === "non-compris" ? "warning" : isTest ? "quiz" : "psychology",
      title,
      text: `${s.topic}${s.notes ? ` — ${s.notes}` : ""}`,
      page: "suivi-etudes",
    });
  });

  items.sort((a, b) => b.at.localeCompare(a.at));
  return items;
}
