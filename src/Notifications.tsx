import { useEffect, useRef, useState } from "react";
import type { Account, Shared } from "./accounts";
import { NOTIF_READ_KEY, buildAccountNotifications, playNotificationSound } from "./notificationEngine";
import type { AppData, PageId } from "./types";
import { Btn, Empty, Heading, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

export default function StudentNotifications({
  account,
  shared,
  data,
  onNavigate,
  onTestAlert,
}: {
  account: Account;
  shared: Shared;
  data: AppData;
  onNavigate: (p: PageId, ctx?: string) => void;
  onTestAlert?: () => void;
}) {
  const { language } = useLanguage();
  const tr = (k: string) => t(k, language);
  const [read, setRead] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem(NOTIF_READ_KEY(account.id)) ?? "[]") as string[]; } catch { return []; }
  });

  const items = buildAccountNotifications(account, shared, data, language);
  const unread = items.filter((i) => !read.includes(i.id)).length;
  const prevUnreadRef = useRef(unread);

  useEffect(() => {
    if (unread > prevUnreadRef.current) {
      playNotificationSound();
    }
    prevUnreadRef.current = unread;
  }, [unread]);

  function mark(ids: string[]) {
    const next = Array.from(new Set([...read, ...ids]));
    setRead(next);
    try { window.localStorage.setItem(NOTIF_READ_KEY(account.id), JSON.stringify(next)); } catch { /* ignoré */ }
  }

  const [pushSupported] = useState(() => {
    try { return typeof window !== "undefined" && "Notification" in window; } catch { return false; }
  });
  const [pushPermission, setPushPermission] = useState<string>(() => {
    try { return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "denied"; } catch { return "denied"; }
  });

  function requestPushPermission() {
    if (!pushSupported) return;
    try {
      const result = Notification.requestPermission();
      if (result && typeof result.then === "function") {
        void result.then((perm) => {
          setPushPermission(perm);
          if (perm === "granted") {
            try {
              new Notification("Student World AI", {
                body: language === "fr" ? "Notifications activées avec succès !" : "Push notifications enabled!",
              });
            } catch { /* ignoré */ }
          }
        }).catch(() => { /* ignoré */ });
      }
    } catch {
      /* ignoré */
    }
  }

  return (
    <>
      <Heading
        eyebrow={`Student World AI · ${tr("notifications")}`}
        title={tr("notifications")}
        description={unread ? tr("notifUnreadCount").replace("{count}", String(unread)) : tr("notifUpToDate")}
        action={
          <div className="record-actions">
            {onTestAlert && (
              <Btn kind="secondary" onClick={onTestAlert}>
                <Sym>notifications_active</Sym> {language === "fr" ? "Tester l’alerte" : "Test alert"}
              </Btn>
            )}
            {unread > 0 && (
              <Btn kind="secondary" onClick={() => mark(items.map((i) => i.id))}>
                {tr("notifMarkAllRead")}
              </Btn>
            )}
          </div>
        }
      />

      {pushSupported && pushPermission === "default" && (
        <section className="card notif-push-banner">
          <div className="notif-push-row">
            <div>
              <h3>{language === "fr" ? "Activer les notifications push" : "Enable push notifications"}</h3>
              <p className="muted small">
                {language === "fr"
                  ? "Reçois des bannières instantanées et des alertes sonores pour tes messages et révisions."
                  : "Receive instant banners and sound alerts for messages and study reminders."}
              </p>
            </div>
            <Btn kind="primary" onClick={requestPushPermission}>
              {language === "fr" ? "Activer" : "Enable"}
            </Btn>
          </div>
        </section>
      )}

      {items.length ? (
        <div className="record-list">
          {items.map((i) => (
            <article className={`record-card notif ${read.includes(i.id) ? "" : "unread"}`} key={i.id}>
              <span className="record-icon"><Sym>{i.icon}</Sym></span>
              <div className="record-details">
                <h3>{i.title}</h3>
                <p>{i.text}</p>
                <p className="muted small">{dateLabel(i.at, language)}</p>
              </div>
              <div className="record-actions">
                <Btn kind="secondary" onClick={() => { mark([i.id]); onNavigate(i.page, i.context); }}>
                  {tr("notifOpen")}
                </Btn>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty icon="notifications" title={tr("notifNothingNew")} text={tr("notifEmptyDescription")} />
        </section>
      )}
    </>
  );
}
