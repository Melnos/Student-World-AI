import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import photoUrls from "./photo-list.json";
import type { PageId } from "./types";
import { SiteLogo, Sym } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

import bibliothequeImg from "./assets/landing/bibliotheque.jpg";
import candidaturesImg from "./assets/landing/candidatures.jpg";
import communauteImg from "./assets/landing/communaute.jpg";
import competitionsImg from "./assets/landing/competitions.jpg";
import internshipsImg from "./assets/landing/internships.jpg";
import opportunitesImg from "./assets/landing/opportunites.jpg";
import scholarshipsImg from "./assets/landing/scholarships.jpg";
import trainingImg from "./assets/landing/training.jpg";

const CHAPTER_PHOTOS: Record<string, string> = {
  opportunites: opportunitesImg,
  candidatures: candidaturesImg,
  bibliotheque: bibliothequeImg,
  communaute: communauteImg,
};
const localPhotos: string[] = [
  opportunitesImg,
  candidaturesImg,
  bibliothequeImg,
  communauteImg,
  scholarshipsImg,
  internshipsImg,
  trainingImg,
  competitionsImg,
];
function chapterPhoto(name: string): string | undefined {
  return CHAPTER_PHOTOS[name];
}

// Banque de photos locales optimisées + secours externe si besoin
const REMOTE: string[] = photoUrls;
const POOL: string[] = localPhotos.length >= 8 ? localPhotos : [...localPhotos, ...REMOTE];
function nextVisit(): number {
  try { const n = Number(window.localStorage.getItem("lp-visit") ?? "0") + 1; window.localStorage.setItem("lp-visit", String(n)); return n; } catch { return Math.floor(Math.random() * 1000); }
}
function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i], y = a[j]; if (x !== undefined && y !== undefined) { a[i] = y; a[j] = x; } }
  return a;
}


type Chapter = { id: string; icon: string; short: string; label: string; title: string; text: string; page: PageId };
const chapterContent = (language: "en" | "fr"): Chapter[] => [
  { id: "opportunites", icon: "work_outline", short: t("lp_chapter_opportunities", language), label: `01 · ${t("lp_chapter_opportunities", language)}`, title: t("lp_official_offers", language), text: t("lp_official_offers_text", language), page: "opportunites" },
  { id: "candidatures", icon: "calendar_month", short: t("applications", language), label: `02 · ${t("lp_chapter_applications", language)}`, title: t("lp_applications_title", language), text: t("lp_applications_text", language), page: "suivi-candidatures" },
  { id: "bibliotheque", icon: "local_library", short: t("lp_chapter_library", language), label: `03 · ${t("lp_chapter_library", language)}`, title: t("lp_library_title", language), text: t("lp_library_text", language), page: "bibliotheque" },
  { id: "communaute", icon: "groups", short: t("community", language), label: `04 · ${t("lp_chapter_community", language)}`, title: t("lp_community_title", language), text: t("lp_community_text", language), page: "communaute" },
];
const keywordKeys = ["lp_keyword_study", "lp_keyword_search", "lp_keyword_share", "lp_keyword_collaborate", "lp_keyword_progress", "lp_keyword_succeed", "lp_keyword_help", "lp_keyword_dare"];
const stepContent = (language: "en" | "fr") => [
  { icon: "person_add", title: t("lp_step_account", language), text: t("lp_step_account_text", language) },
  { icon: "travel_explore", title: t("lp_step_track", language), text: t("lp_step_track_text", language) },
  { icon: "diversity_3", title: t("lp_step_together", language), text: t("lp_step_together_text", language) },
];
const profileContent = (language: "en" | "fr") => [
  { icon: "school", label: t("lp_student", language), title: t("lp_student_title", language), items: [1, 2, 3, 4, 5].map((i) => t(`lp_student_item_${i}`, language)), cta: t("lp_student_cta", language), page: "inscription" as PageId },
  { icon: "domain", label: t("lp_organization", language), title: t("lp_organization_title", language), items: [1, 2, 3, 4].map((i) => t(`lp_organization_item_${i}`, language)), cta: t("lp_organization_cta", language), page: "inscription" as PageId },
  { icon: "verified_user", label: t("lp_administration", language), title: t("lp_administration_title", language), items: [1, 2, 3, 4].map((i) => t(`lp_administration_item_${i}`, language)), cta: "", page: "connexion" as PageId },
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function Glyph({ name }: { name: string }) {
  return <Sym>{name}</Sym>;
}
function Photo({
  src,
  className,
  onFail,
  eager = false,
  priority = false,
}: {
  src: string | undefined;
  className: string;
  onFail: (s: string) => void;
  eager?: boolean;
  priority?: boolean;
}) {
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const effectiveSrc = fallbackSrc ?? src ?? localPhotos[0];
  if (!effectiveSrc) return null;
  return (
    <img
      className={className}
      src={effectiveSrc}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      referrerPolicy="no-referrer"
      onError={() => {
        if (src && !fallbackSrc && localPhotos[0] && src !== localPhotos[0]) {
          setFallbackSrc(localPhotos[0]);
        }
        if (src) onFail(src);
      }}
    />
  );
}
function Item({ icon, title, sub, k }: { icon: string; title: string; sub: string; k: number }) {
  return (
    <div className="lp-item" style={{ ["--k" as string]: k }}>
      <span className="lp-item-ico"><Glyph name={icon} /></span>
      <div><strong>{title}</strong><small>{sub}</small></div>
    </div>
  );
}

function CardFace({ id, language }: { id: string; language: "en" | "fr" }) {
  if (id === "opportunites") {
    return (<>
      <div className="lp-pills">{["lp_scholarships", "lp_internships", "lp_training", "lp_competitions"].map((key) => <span key={key}>{t(key, language)}</span>)}</div>
      <Item k={0} icon="school" title={t("lp_scholarships_title", language)} sub={t("lp_scholarships_sub", language)} />
      <Item k={1} icon="business_center" title={t("lp_internships_title", language)} sub={t("lp_internships_sub", language)} />
      <Item k={2} icon="workspace_premium" title={t("lp_training_title", language)} sub={t("lp_training_sub", language)} />
      <div className="lp-src"><Glyph name="verified" />{t("lp_verified_source", language)}</div>
    </>);
  }
  if (id === "candidatures") {
    return (<>
      <div className="lp-steps">
        {([
          ["lp_to_prepare", "lp_documents"],
          ["lp_in_progress", "lp_at_your_pace"],
          ["lp_sent", "lp_await_reply"],
          ["lp_accepted", "lp_well_done"],
        ] as const).map(([title, detail], i) => (
          <div key={title} className={i < 3 ? "done" : ""} style={{ ["--k" as string]: i }}><i /><span><b>{t(title, language)}</b><small>{t(detail, language)}</small></span></div>
        ))}
      </div>
      <div className="lp-cal" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} className={[3, 8, 11].includes(i) ? "hot" : ""} style={{ ["--k" as string]: i }} />)}</div>
      <div className="lp-src"><Glyph name="event" />{t("lp_dates", language)}</div>
    </>);
  }
  if (id === "bibliotheque") {
    return (<>
      <div className="lp-search"><Glyph name="search" />{t("lp_search_resource", language)}</div>
      <div className="lp-tiles">{([
        ["lp_courses", "lp_supports"],
        ["lp_books", "lp_references"],
        ["lp_summaries", "lp_homemade"],
        ["lp_study_sheets", "lp_quick_review"],
      ] as const).map(([title, detail], i) => <div key={title} style={{ ["--k" as string]: i }}><Glyph name="folder" /><b>{t(title, language)}</b><small>{t(detail, language)}</small></div>)}</div>
    </>);
  }
  return (<>
    <div className="lp-bubble" style={{ ["--k" as string]: 0 }}>{t("lp_chat_question", language)}</div>
    <div className="lp-bubble me" style={{ ["--k" as string]: 1 }}>{t("lp_chat_reply", language)}</div>
    <div className="lp-bubble" style={{ ["--k" as string]: 2 }}>{t("lp_chat_thanks", language)}</div>
    <div className="lp-avatars"><i /><i /><i /><span>{t("lp_study_group", language)}</span><em>{t("lp_can_help", language)}</em></div>
  </>);
}

export default function ScrollLanding({ onNavigate }: { onNavigate: (page: PageId, contextId?: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const { language, setLanguage } = useLanguage();
  const title = t("lp_title", language);
  const statement = t("lp_statement", language).split(" ");
  const chapters = chapterContent(language);
  const stepsContent = stepContent(language);
  const profiles = profileContent(language);
  const [order] = useState(() => {
    const base = shuffle(POOL);
    const k = (nextVisit() * 5) % Math.max(1, base.length);
    return [...base.slice(k), ...base.slice(0, k)];
  });
  const [failed, setFailed] = useState<string[]>([]);
  const imgs = useMemo(() => order.filter((u) => !failed.includes(u)), [order, failed]);
  const pick = (i: number): string | undefined => imgs[i % Math.max(1, imgs.length)];
  const fail = (s: string) => setFailed((f) => (f.includes(s) ? f : [...f, s]));

  useEffect(() => {
    const el = root.current;
    const q = <T extends HTMLElement>(sel: string) => el?.querySelector<T>(sel) ?? null;
    const hero = q(".lp-hero"), stage = q(".lp-stage"), head = q(".lp-head"), scene = q(".lp-scene"), intro = q(".lp-intro");
    const stm = q(".lp-stm"), gal = q(".lp-gal"), track = q(".lp-track"), top = q(".lp-top"), heroPhoto = q(".lp-hero-photo");
    const prof = q(".lp-prof"), profBg = q(".lp-prof-bg"), st = q(".lp-st"), stFill = q(".lp-st-fill");
    if (!el || !hero || !stage || !head || !scene || !intro || !stm || !gal || !track || !top || !heroPhoto || !prof || !profBg || !st || !stFill) return;
    const all = <T extends HTMLElement>(sel: string) => Array.from(el.querySelectorAll<T>(sel));
    const cards = all(".lp-card"), chaps = all(".lp-chap"), dots = all(".lp-dots button"), words = all(".lp-w"), fps = all(".lp-fp");
    const steps = all(".lp-step"), stbgs = all(".lp-stbg");
    const shots = all(".lp-shot"), bds = all(".lp-bd"), gchips = all(".lp-gchip"), flips = all(".lp-flip");
    const galBg = q(".lp-gal-bg"), bubble = q(".lp-cursor"), endSec = q(".lp-end"), ctaL = q(".lp-cta-photo.l"), ctaR = q(".lp-cta-photo.r");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(pointer: fine)").matches;

    const io = new IntersectionObserver((entries) => entries.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: 0.12 });
    el.querySelectorAll(".lp-rv").forEach((n) => io.observe(n));

    let sp = 0, mx = 0, my = 0, sx = 0, sy = 0, lastY = scrollY, raf = 0, vel = 0, px0 = 0, py0 = 0, cx = 0, cy = 0;
    let last = performance.now();
    let dirtyFrames = 4;
    const wake = (frames = 4) => { dirtyFrames = Math.max(dirtyFrames, frames); };
    const onMove = (e: PointerEvent) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
      px0 = e.clientX;
      py0 = e.clientY;
      wake(32);
    };
    const onScrollOrResize = () => wake(40);
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("scroll", onScrollOrResize, { passive: true });
    addEventListener("resize", onScrollOrResize, { passive: true });
    const mag = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(".button-primary");
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    };
    const unmag = (e: PointerEvent) => { (e.target as HTMLElement).closest<HTMLElement>(".button-primary")?.style.removeProperty("transform"); };
    el.addEventListener("pointermove", mag);
    el.addEventListener("pointerout", unmag);

    const shotImgs = shots.map((n) => n.querySelector<HTMLElement>("img"));

    const frame = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      const currentY = scrollY;
      const movedY = Math.abs(currentY - lastY) > 0.1;
      const pointerSettled = Math.abs(mx - sx) < 0.0005 && Math.abs(my - sy) < 0.0005;

      if (!movedY && pointerSettled && dirtyFrames <= 0) {
        raf = requestAnimationFrame(frame);
        return;
      }
      if (dirtyFrames > 0) dirtyFrames -= 1;

      // ---- 1. READ PHASE (zero layout writes interleaved) ----
      const vw = innerWidth;
      const vh = innerHeight;
      const docScrollMax = Math.max(1, document.documentElement.scrollHeight - vh);
      const heroTop = hero.getBoundingClientRect().top;
      const heroMax = Math.max(1, hero.offsetHeight - vh);
      const sr = stm.getBoundingClientRect();
      const galRect = gal.getBoundingClientRect();
      const galMax = Math.max(1, gal.offsetHeight - vh);
      const trackWidth = track.scrollWidth;
      const shotRects = shots.map((n) => n.getBoundingClientRect());
      const sr2 = st.getBoundingClientRect();
      const stHeight = st.offsetHeight;
      const stepRects = steps.map((n) => n.getBoundingClientRect());
      const pr = prof.getBoundingClientRect();
      const profHeight = prof.offsetHeight;
      const flipRects = flips.map((f) => f.getBoundingClientRect());
      const endRect = endSec ? endSec.getBoundingClientRect() : null;

      // ---- 2. COMPUTE PHASE ----
      const p = clamp(-heroTop / heroMax);
      sp = reduce ? p : sp + (p - sp) * (1 - Math.pow(0.84, dt / 16.7));
      if (Math.abs(p - sp) < 0.0004) sp = p;
      else wake(4);

      sx += (mx - sx) * 0.09;
      sy += (my - sy) * 0.09;
      vel += ((currentY - lastY) - vel) * 0.14;
      if (Math.abs(vel) < 0.05) vel = 0;
      else wake(4);

      const skew = reduce ? 0 : clamp(vel * 0.05, -4, 4);
      const isMobile = vw <= 768;
      const s = clamp(vw / 1200, 0.5, 1);
      const e = ease(seg(sp, 0.05, 0.2));
      const x = seg(sp, 0.2, 0.97) * (cards.length - 1);
      const ac = Math.round(x);
      const enter = seg(sp, 0.17, 0.26);
      const fl = ease(seg(sp, 0, 0.22));
      const fo = 1 - seg(sp, 0.13, 0.24);
      const a = seg(sp, 0.05, 0.17);
      const k = clamp((vh * 0.85 - sr.top) / (sr.height + vh * 0.3));
      const gp = clamp(-galRect.top / galMax);
      const maxX = Math.max(0, trackWidth - vw + vw * 0.08);

      // ---- 3. WRITE PHASE (GPU transform/opacity only, no layout thrashing) ----
      stage.style.setProperty("--mx", sx.toFixed(3));
      stage.style.setProperty("--my", sy.toFixed(3));

      scene.style.transform = isMobile
        ? `rotateY(${sx * 9 + Math.sin(x * Math.PI) * 3}deg) rotateX(${-sy * 6}deg)`
        : `rotateY(${sx * 8}deg) rotateX(${-sy * 5}deg)`;
      heroPhoto.style.transform = isMobile
        ? `scale(${1 + ease(seg(sp, 0, 0.8)) * 0.08})`
        : `translate3d(${-sx * 20}px, ${-sy * 14}px, 0) scale(${1 + ease(seg(sp, 0, 0.7)) * 0.09})`;

      bds.forEach((b, i) => {
        const v = 1 - clamp(Math.abs(x - i) * 1.3);
        b.style.opacity = String(i === 0 ? Math.max(v, 1 - e) : v * e);
      });
      gchips.forEach((c) => {
        const d = Number(c.dataset.d ?? 1);
        c.style.transform = isMobile
          ? `translate3d(${-sx * 18 * d}px, ${-ease(seg(sp, 0, 0.4)) * 18 * d}px, 0)`
          : `translate3d(${-sx * 42 * d}px, ${-sy * 28 * d - ease(seg(sp, 0, 0.4)) * 32 * d}px, 0)`;
        c.style.opacity = String(1 - seg(sp, 0.72, 0.95));
      });
      cards.forEach((card, i) => {
        const d = clamp(x - i, -1.6, 1.6), absD = Math.abs(d), m = Math.min(absD, 1);
        if (isMobile) {
          const tx = lerp(i * 10 - 12, -d * 205 * s, e);
          const ty = lerp(-i * 6, absD * 18, e);
          const tz = lerp(-i * 22, 70 - absD * 185, e);
          const ry = lerp(-14, d * 22, e);
          const rx = lerp(6, 0, e);
          const sc = lerp(0.93, 1.0 - m * 0.14, e);
          card.style.transform = `translate(-50%,-50%) translate3d(${tx}px,${ty}px,${tz}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sc})`;
          card.style.opacity = String(lerp(i === 0 ? 1 : 0.78, 1 - m * 0.65, e));
          card.style.zIndex = String(i === ac ? 4 : 3 - Math.round(absD));
          card.style.setProperty("--gx", `${50 + sx * 70}%`);
          card.style.setProperty("--gy", `${40 + sy * 70}%`);
          card.classList.toggle("on", i === ac && e > 0.6 && enter > 0.45);
          return;
        }
        const tx = lerp(i * 16 * s - 20, -d * 290 * s, e);
        const ty = lerp(-i * 12, absD * 24, e);
        const tz = lerp(-i * 30, 120 - absD * 250, e);
        const ry = lerp(-22, d * 28, e);
        const rx = lerp(8, 0, e);
        const sc = lerp(0.92, 1.04 - m * 0.14, e);
        card.style.transform = `translate(-50%,-50%) translate3d(${tx}px,${ty}px,${tz}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sc})`;
        card.style.opacity = String(lerp(1, 1 - m * 0.55, e));
        card.style.zIndex = "";
        card.style.setProperty("--gx", `${50 + sx * 80}%`);
        card.style.setProperty("--gy", `${40 + sy * 80}%`);
        card.classList.toggle("on", i === ac && e > 0.7 && enter > 0.5);
      });

      fps.forEach((f, idx) => {
        if (isMobile && idx > 1) { f.style.visibility = "hidden"; return; }
        const X = Number(f.dataset.x ?? 0), Y = Number(f.dataset.y ?? 0), D = Number(f.dataset.d ?? 1);
        const factorX = isMobile ? 12 : 24;
        const factorY = isMobile ? 10 : 20;
        f.style.transform = `translate3d(calc(${X * fl * factorX}vw + ${-sx * 18 * D}px), calc(${Y * fl * factorY}vh + ${-sy * 12 * D}px), 0) scale(${1 + fl * (isMobile ? 0.18 : 0.35) * D}) rotate(${fl * X * 5}deg)`;
        f.style.opacity = String(fo);
        f.style.visibility = fo > 0.01 ? "visible" : "hidden";
      });

      intro.style.opacity = String(1 - a);
      intro.style.transform = `translate3d(0, ${-a * (isMobile ? 24 : 42)}px, 0)`;
      intro.style.pointerEvents = a < 0.6 ? "auto" : "none";
      chaps.forEach((c, i) => {
        const d = x - i, v = (1 - clamp(Math.abs(d) * (isMobile ? 2.0 : 1.7))) * enter;
        c.style.opacity = String(v);
        c.style.transform = `translate3d(0, ${-d * (isMobile ? 24 : 48)}px, 0)`;
        c.style.pointerEvents = v > 0.5 ? "auto" : "none";
      });
      dots.forEach((d, i) => d.classList.toggle("on", i === ac && enter > 0.5));

      words.forEach((w, i) => {
        const on = k * words.length * 1.15 > i;
        w.style.opacity = on ? "1" : "0.16";
        w.classList.toggle("lit", on);
      });

      track.style.transform = `translate3d(${-gp * maxX}px, 0, 0)`;
      shots.forEach((n, i) => {
        const r = shotRects[i];
        if (!r) return;
        const off = (r.left + r.width / 2 - vw / 2) / vw;
        n.style.transform = isMobile
          ? `rotate(${-off * 3}deg) translateY(${Math.abs(off) * 10}px) scale(${1 - Math.min(Math.abs(off), 1) * 0.05})`
          : `skewX(${-skew * 0.6}deg) rotate(${-off * 4}deg) translateY(${Math.abs(off) * 16}px) scale(${1 - Math.min(Math.abs(off), 1.1) * 0.06})`;
        const im = shotImgs[i];
        if (im) {
          const shiftX = clamp(-off * (isMobile ? 16 : 22), -20, 20);
          im.style.transform = `translate3d(${shiftX}px, 0, 0) scale(1.12)`;
        }
      });
      if (galBg) galBg.style.transform = `translate3d(${lerp(14, -46, gp)}vw,-50%,0)`;

      if (isMobile) {
        const sp2m = clamp((vh * 0.65 - sr2.top) / Math.max(1, sr2.height - vh * 0.25));
        stFill.style.transform = `scaleY(${seg(sp2m, 0.04, 0.94)})`;
        let activeSt = 0;
        let bestDist = Infinity;
        steps.forEach((n, i) => {
          const r = stepRects[i];
          if (!r) return;
          const dist = Math.abs(r.top + r.height / 2 - vh * 0.5);
          if (dist < bestDist) { bestDist = dist; activeSt = i; }
          const kk = reduce ? 1 : ease(clamp((vh * 0.94 - r.top) / (vh * 0.48)));
          n.style.opacity = String(0.18 + kk * 0.82);
          n.style.transform = `perspective(1200px) translate3d(0, ${(1 - kk) * 48}px, 0) rotateX(${(1 - kk) * 28}deg) scale(${0.92 + kk * 0.08})`;
        });
        stbgs.forEach((b, i) => { b.style.opacity = i === activeSt ? "1" : "0"; });

        const ppm = clamp((vh * 0.8 - pr.top) / Math.max(1, pr.height + vh * 0.2));
        profBg.style.transform = `scale(${1.04 + ppm * 0.1})`;
        flips.forEach((f, i) => {
          const r = flipRects[i];
          if (!r) return;
          const kk = reduce ? 1 : ease(clamp((vh * 0.96 - r.top) / (vh * 0.54)));
          f.style.transform = `perspective(1300px) rotateY(${(1 - kk) * 180}deg) translateY(${(1 - kk) * 36}px) translateZ(${kk * 12}px)`;
          f.style.opacity = String(clamp(kk * 3.2));
        });
      } else {
        const sp2 = clamp(-sr2.top / Math.max(1, stHeight - vh));
        stFill.style.transform = `scaleX(${seg(sp2, 0.08, 0.92)})`;
        steps.forEach((n, i) => {
          const kk = ease(seg(sp2, 0.06 + i * 0.26, 0.34 + i * 0.26));
          n.style.opacity = String(kk);
          n.style.transform = `perspective(1300px) translate3d(0, ${(1 - kk) * 76}px, 0) rotateX(${(1 - kk) * 32}deg) scale(${0.9 + kk * 0.1})`;
        });
        const stIdx = Math.min(steps.length - 1, Math.floor(sp2 * steps.length * 0.999));
        stbgs.forEach((b, i) => { b.style.opacity = i === stIdx ? "1" : "0"; });
        const pp = clamp(-pr.top / Math.max(1, profHeight - vh));
        profBg.style.transform = `scale(${1.05 + pp * 0.1}) translate3d(${-sx * 16}px, ${-sy * 12}px, 0)`;
        flips.forEach((f, i) => {
          const kk = ease(seg(pp, 0.04 + i * 0.2, 0.36 + i * 0.2));
          f.style.transform = `perspective(1400px) rotateY(${(1 - kk) * 180}deg) translateY(${(1 - kk) * 44}px) translateZ(${kk * 18}px)`;
          f.style.opacity = String(clamp(kk * 4));
        });
      }

      if (bubble) {
        cx += (px0 - cx) * 0.16;
        cy += (py0 - cy) * 0.16;
        const inGal = fine && galRect.top < vh * 0.5 && galRect.bottom > vh * 0.6 && py0 > 0;
        bubble.style.transform = `translate3d(${cx + 18}px, ${cy + 18}px, 0) scale(${inGal ? 1 : 0})`;
      }
      if (endRect && ctaL && ctaR) {
        const ek = ease(clamp((vh - endRect.top) / (vh + endRect.height * 0.4)));
        ctaL.style.transform = `translate3d(${ek * 3}vw, ${(1 - ek) * 42}px, 0)`;
        ctaR.style.transform = `translate3d(${-ek * 3}vw, ${(1 - ek) * -42}px, 0)`;
      }

      head.classList.toggle("hide", currentY > lastY && currentY > 140);
      lastY = currentY;
      top.style.transform = `scaleX(${clamp(currentY / docScrollMax)})`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      removeEventListener("pointermove", onMove);
      removeEventListener("scroll", onScrollOrResize);
      removeEventListener("resize", onScrollOrResize);
      el.removeEventListener("pointermove", mag);
      el.removeEventListener("pointerout", unmag);
    };
  }, []);

  const goTo = (id: string) => (event: { preventDefault: () => void }) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const jumpToChapter = (index: number) => {
    const hero = root.current?.querySelector<HTMLElement>(".lp-hero");
    if (!hero) return;
    const progress = 0.2 + (index / Math.max(1, chapters.length - 1)) * 0.77;
    const maxScroll = Math.max(0, hero.offsetHeight - innerHeight);
    const targetTop = hero.getBoundingClientRect().top + scrollY + progress * maxScroll;
    window.scrollTo({
      top: targetTop,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <div className="lp" ref={root}>
      <div className="lp-curtain" aria-hidden="true"><span className="brand-mark"><SiteLogo /></span><strong>Student World AI</strong></div>
      <div className="lp-top" aria-hidden="true" />
      <div className="lp-cursor" aria-hidden="true">{t("lp_scroll", language)}</div>
      <header className="lp-head">
        <a className="brand" href="#/accueil" onClick={(e) => e.preventDefault()}>
          <span className="brand-mark"><SiteLogo /></span><span>Student World AI</span>
        </a>
        <nav aria-label="Navigation du site">
          <a href="#fonctionnalites" onClick={goTo("fonctionnalites")}>{t("lp_features", language)}</a>
          <a href="#etapes" onClick={goTo("etapes")}>{t("lp_how_it_works", language)}</a>
          <a href="#profils" onClick={goTo("profils")}>{t("lp_profiles", language)}</a>
          <a href="#/inscription/organisation" onClick={(e) => { e.preventDefault(); onNavigate("inscription", "organisation"); }}>{language === "fr" ? "Devenir partenaire" : "Become a partner"}</a>
        </nav>
        <div className="acts">
          <div className="lp-language-switch" role="group" aria-label={t("selectLanguage", language)}>
            <button type="button" aria-label={t("english", language)} aria-pressed={language === "en"} className={language === "en" ? "on" : ""} onClick={() => setLanguage("en")}>EN</button>
            <button type="button" aria-label={t("french", language)} aria-pressed={language === "fr"} className={language === "fr" ? "on" : ""} onClick={() => setLanguage("fr")}>FR</button>
          </div>
          <button className="button button-secondary" type="button" onClick={() => onNavigate("connexion")}>{t("lp_login", language)}</button>
          <button className="button button-primary" type="button" onClick={() => onNavigate("inscription")}>{t("lp_signup", language)}</button>
        </div>
      </header>

      <section className="lp-hero" id="fonctionnalites">
        <div className="lp-stage">
          <div className="lp-blob b1" /><div className="lp-blob b2" /><div className="lp-blob b3" /><div className="lp-glow" />
          {[0, 1, 2, 3].map((i) => {
            const f = [{ cls: "fp1", x: 0.9, y: -0.7, d: 1.2 }, { cls: "fp2", x: 0.7, y: 0.8, d: 1.7 }, { cls: "fp3", x: -0.3, y: -0.9, d: 0.9 }, { cls: "fp4", x: 1, y: 0.2, d: 1.4 }][i];
            if (!f) return null;
            return <div className={`lp-fp ${f.cls}`} key={f.cls} data-x={f.x} data-y={f.y} data-d={f.d} aria-hidden="true"><Photo className="" src={pick(4 + i)} onFail={fail} eager /></div>;
          })}
          <div className="lp-copy">
            <div className="lp-intro">
              <span className="landing-tag lp-pop" style={{ animationDelay: "0.06s" }}><Glyph name="public" /> {t("lp_for_students_mobile", language)}</span>
              <p className="eyebrow eyebrow-light lp-pop" style={{ animationDelay: "0.1s" }}>{t("lp_motto", language)}</p>
              <h1 aria-label={title}>{title.split(" ").map((w, i) => (
                <Fragment key={i}><span className="lp-hwm" aria-hidden="true"><span className="lp-hw" style={{ animationDelay: `${0.12 + i * 0.035}s` }}>{w}</span></span>{" "}</Fragment>
              ))}</h1>
              <p className="lp-lead lp-pop" style={{ animationDelay: "0.28s" }}>{t("lp_lead", language)}</p>
              <div className="lp-actions lp-pop" style={{ animationDelay: "0.34s" }}>
                <button className="button button-primary" type="button" onClick={() => onNavigate("inscription")}>{t("lp_create_space", language)} <span aria-hidden="true">→</span></button>
                <button className="button button-secondary" type="button" onClick={() => onNavigate("inscription", "organisation")}>{language === "fr" ? "Devenir partenaire" : "Become a partner"}</button>
                <a className="landing-secondary-link" href="#etapes" onClick={goTo("etapes")}>{t("lp_discover", language)}</a>
              </div>
              <span className="lp-hint lp-pop" style={{ animationDelay: "0.45s" }}>{t("lp_scroll", language)}</span>
            </div>
            {chapters.map((c) => (
              <div className="lp-chap" key={c.id}>
                <p className="eyebrow">{c.label}</p>
                <h2>{c.title}</h2>
                <p className="lp-lead">{c.text}</p>
                <button className="button button-secondary" type="button" onClick={() => onNavigate(c.page)}>{t("lp_discover_short", language)} <span aria-hidden="true">→</span></button>
              </div>
            ))}
          </div>
          <div className="lp-3d">
            <div className="lp-hero-photo" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => <Photo key={i} className="lp-bd" src={chapterPhoto(chapters[i]?.id ?? "") ?? pick(i)} onFail={fail} eager={i <= 1} priority={i === 0} />)}
              <div className="lp-hero-tint" />
            </div>
            <div className="lp-floor" aria-hidden="true" />
            <div className="lp-scene">
              {chapters.map((c, i) => (
                <div className="lp-card" key={c.id} role="button" tabIndex={0} aria-label={c.short} onClick={() => jumpToChapter(i)} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); jumpToChapter(i); } }}>
                  <div className="lp-card-head"><span className="lp-ico"><Glyph name={c.icon} /></span><strong>{c.short}</strong></div>
                  <CardFace id={c.id} language={language} />
                </div>
              ))}
            </div>
            <div className="lp-gchip g1" data-d="1.2" aria-hidden="true"><Glyph name="verified" />{t("lp_official_source_chip", language)}</div>
            <div className="lp-gchip g2" data-d="0.8" aria-hidden="true"><Glyph name="devices" />{t("lp_light_mobile", language)}</div>
            <div className="lp-gchip g3" data-d="1.5" aria-hidden="true"><Glyph name="language" />{t("lp_all_countries", language)}</div>
          </div>
          <div className="lp-dots" role="tablist" aria-label={t("lp_features", language)}>
            {chapters.map((c, i) => (
              <button key={c.id} type="button" role="tab" aria-label={c.short} onClick={() => jumpToChapter(i)} />
            ))}
          </div>
        </div>
      </section>

      <section className="lp-stm-wrap">
        <p className="eyebrow lp-rv">{t("lp_semester", language)}</p>
        <h2 className="lp-stm" aria-label={statement.join(" ")}>{statement.map((w, i) => <span className={`lp-w${/^(étudier|study|entreprendre|build|s[’']entraider|support)$/i.test(w.replace(/[,.;:!?]+$/g, "")) ? " em" : ""}`} key={i}>{w}</span>)}</h2>
      </section>

      <section className="lp-gal">
        <div className="lp-gal-stage">
          <div className="lp-gal-bg" aria-hidden="true">CAMPUS</div>
          <div className="lp-gal-head"><p className="eyebrow">{t("lp_campus_life", language)}</p><h2>{t("lp_study_not_alone", language)}</h2></div>
          <div className="lp-track">
            {keywordKeys.map((key, i) => {
              const keyword = t(key, language);
              return (
              <figure className="lp-shot" key={key}>
                <div className="lp-shot-img"><Photo className="" src={pick(8 + i)} onFail={fail} /><figcaption><span>0{i + 1}</span>{keyword}</figcaption></div>
              </figure>
              );
            })}
          </div>
        </div>
      </section>

      <section className="lp-st" id="etapes">
        <div className="lp-st-stage">
          <div className="lp-st-photo">{[0, 1, 2].map((i) => <Photo key={i} className="lp-stbg" src={pick(12 + i)} onFail={fail} eager={false} />)}<div className="lp-st-tint" /></div>
          <div className="lp-st-head"><p className="eyebrow">{t("lp_how_it_works", language)}</p><h2>{t("lp_three_steps", language)}</h2></div>
          <div className="lp-st-body">
            <div className="lp-st-line" aria-hidden="true"><i className="lp-st-fill" /></div>
            {stepsContent.map((s, i) => (
              <article className="lp-step" key={s.icon}><span className="lp-stnum">0{i + 1}</span>
                <div className="lp-st-glass"><span className="lp-ico"><Glyph name={s.icon} /></span><h3>{s.title}</h3><p>{s.text}</p></div></article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-prof" id="profils">
        <div className="lp-prof-stage">
          <div className="lp-prof-photo"><Photo className="lp-prof-bg" src={pick(2)} onFail={fail} eager={false} /><div className="lp-prof-tint" /></div>
          <div className="lp-prof-head"><p className="eyebrow">{t("lp_profiles", language)}</p><h2>{t("lp_three_experiences", language)}</h2></div>
          <div className="lp-flips">
            {profiles.map((pf) => (
              <div className="lp-flip" key={pf.icon}>
                <div className="lp-flip-in">
                  <div className="lp-face lp-back"><Glyph name={pf.icon} /></div>
                  <div className="lp-face lp-front">
                    <span className="lp-ico"><Glyph name={pf.icon} /></span>
                    <p className="eyebrow">{pf.label}</p>
                    <h3>{pf.title}</h3>
                    <ul>{pf.items.map((it) => <li key={it}>{it}</li>)}</ul>
                    {pf.cta ? <button className="button button-primary" type="button" onClick={() => onNavigate(pf.page, pf.label === t("lp_organization", language) ? "organisation" : undefined)}>{pf.cta} <span aria-hidden="true">→</span></button> : <span className="lp-reserved"><Glyph name="lock" />{t("lp_team_only", language)}</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-end">
        <Photo className="lp-cta-photo l" src={pick(5)} onFail={fail} />
        <Photo className="lp-cta-photo r" src={pick(6)} onFail={fail} />
        <h2 className="lp-rv">{t("lp_ready", language)}</h2>
        <div className="lp-rv" style={{ transitionDelay: "120ms", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
          <button className="button button-primary lp-shine" type="button" onClick={() => onNavigate("inscription")}>{t("lp_create_space", language)} <span aria-hidden="true">→</span></button>
          <button className="button button-secondary" type="button" onClick={() => onNavigate("inscription", "organisation")}>{language === "fr" ? "Devenir partenaire" : "Become a partner"}</button>
        </div>
      </section>
      <footer className="landing-footer">Student World AI <span>·</span> {t("lp_footer", language)} <span>·</span> {t("lp_photo_credits", language)}</footer>
    </div>
  );
}
