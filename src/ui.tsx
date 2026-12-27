import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import logoUrl from "./assets/logo.png";

export function Sym({ children }: { children: string }) {
  return <span className="glyph material-symbols-outlined icon-mark" aria-hidden="true">{children}</span>;
}
export function Heading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>{action}</div>;
}
export function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Sym>{icon}</Sym></span><h3>{title}</h3><p>{text}</p>{action}</div>;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
export function Notice({ children, kind = "info" }: { children: ReactNode; kind?: "info" | "warning" }) {
  return <div className={`notice notice-${kind}`}><Sym>{kind === "info" ? "info" : "warning"}</Sym><span>{children}</span></div>;
}
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <>{shown}</>;
}
export function Stat({ label, value, icon, detail }: { label: string; value: number | string; icon: string; detail: string }) {
  return <article className="stat-card"><span className="stat-icon"><Sym>{icon}</Sym></span><span className="stat-label">{label}</span><strong className="stat-value">{typeof value === "number" ? <CountUp value={value} /> : value}</strong><span className="stat-detail">{detail}</span></article>;
}
export function SiteLogo({ size = 40 }: { size?: number }) {
  return (
    <img
      src={logoUrl}
      alt="Student World AI"
      className="site-logo-img"
      decoding="async"
      style={{
        height: `${size}px`,
        width: "auto",
        maxWidth: `${size}px`,
        display: "block",
        objectFit: "contain",
      }}
    />
  );
}
export function Avatar({ name, photo, size = 40 }: { name: string; photo?: string | undefined; size?: number }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [photo]);
  return photo && !broken
    ? <img className="avatar-img" src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ width: size, height: size }} />
    : <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</span>;
}
export function Btn({ children, onClick, kind = "primary", type = "button", disabled = false }: { children: ReactNode; onClick?: () => void; kind?: "primary" | "secondary" | "quiet" | "danger"; type?: "button" | "submit"; disabled?: boolean }) {
  return <button className={`button button-${kind}`} type={type} onClick={onClick} disabled={disabled}>{children}</button>;
}
export function Badge({ tone = "neutral", children }: { tone?: "ok" | "warn" | "bad" | "neutral"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const content = (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}>×</button></div>
        {children}
      </section>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
export function dateLabel(value: string, language: "en" | "fr" = "fr"): string {
  if (!value) return language === "en" ? "Date not specified" : "Date à préciser";
  const d = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(d.getTime())) return language === "en" ? "Invalid date" : "Date invalide";
  return new Intl.DateTimeFormat(language === "en" ? "en-US" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(d);
}
export function download(name: string, content: string, mime: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
export function safeHttpUrl(raw: string): string | undefined {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}
