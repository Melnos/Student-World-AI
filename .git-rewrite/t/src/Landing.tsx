import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import photoUrls from "./photo-list.json";
import type { PageId } from "./types";

const photoFiles = import.meta.glob<string>("./assets/landing/*.{webp,jpg,jpeg,png}", { eager: true, query: "?url", import: "default" });
const localPhotos = Object.values(photoFiles);
function chapterPhoto(name: string): string | undefined {
  const key = Object.keys(photoFiles).find((k) => k.includes(`/${name}.`));
  return key ? photoFiles[key] : undefined;
}

// Banque de photos libres de droits (Pexels et Unsplash). À chaque chargement, l'ordre change.
// Tes propres images placées dans src/assets/landing passent en premier.
const REMOTE: string[] = photoUrls;
// Si tu as téléchargé les photos (npm run photos), on n'utilise qu'elles : plus rapide et indépendant d'internet.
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
const CHAPTERS: Chapter[] = [
  { id: "opportunites", icon: "work_outline", short: "Opportunités", label: "01 · Opportunités vérifiées", title: "Des offres reliées à leurs sources officielles.", text: "Bourses, stages et formations : chaque offre vérifiée renvoie vers son organisateur.", page: "opportunites" },
  { id: "candidatures", icon: "calendar_month", short: "Candidatures", label: "02 · Candidatures suivies", title: "Tes dossiers, leurs étapes, les dates à ne pas manquer.", text: "Suis chaque candidature, de la préparation jusqu’à la réponse.", page: "suivi-candidatures" },
  { id: "bibliotheque", icon: "local_library", short: "Bibliothèque", label: "03 · Bibliothèque étudiante", title: "Tes ressources de cours au même endroit.", text: "Range tes cours, tes fiches et tes résumés, et retrouve-les en un instant.", page: "bibliotheque" },
  { id: "communaute", icon: "groups", short: "Communauté", label: "04 · Communauté et entraide", title: "Des groupes d’étude et des étudiants qui partagent.", text: "Pose une question, aide les autres, partage tes conseils.", page: "communaute" },
];
const TITLE = "Ton campus numérique pour réussir tes études et saisir chaque opportunité.";
const STATEMENT = "Un campus pour tous les domaines : étudier, entreprendre et s’entraider, sans courir après l’information.".split(" ");
const EMPH = /étudier|entreprendre|s’entraider/;
const KEYWORDS = ["Étudier", "Chercher", "Partager", "Collaborer", "Progresser", "Réussir", "S’entraider", "Oser"];
const STEPS = [
  { icon: "person_add", title: "Crée ton compte", text: "Étudiant ou organisation : choisis ton espace et confirme ton adresse e-mail." },
  { icon: "travel_explore", title: "Trouve et suis", text: "Parcours les opportunités, garde les bonnes et suis chaque candidature jusqu’à la réponse." },
  { icon: "diversity_3", title: "Avance ensemble", text: "Range tes ressources, pose tes questions et rejoins des groupes d’étude." },
];
const PROFILES = [
  { icon: "school", label: "Étudiant", title: "L’utilisateur principal", items: ["Opportunités, bourses, stages et concours", "Suivi des candidatures et calendrier", "Bibliothèque et espace de travail", "Assistant IA et groupes d’étude", "Progression et notifications"], cta: "Créer mon compte étudiant", page: "inscription" as PageId },
  { icon: "domain", label: "Organisation", title: "Un espace indépendant", items: ["Profil de l’organisation", "Publication de bourses, stages, emplois, formations et concours", "Candidatures reçues et profils des candidats", "Statistiques de tes offres"], cta: "Espace organisation", page: "inscription" as PageId },
  { icon: "verified_user", label: "Administration", title: "Une plateforme fiable", items: ["Validation des offres", "Gestion des utilisateurs et des organisations", "Modération et signalements", "Rapports et journal d’activité"], cta: "", page: "connexion" as PageId },
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function Glyph({ name }: { name: string }) {
  return <span className="glyph material-symbols-outlined" aria-hidden="true">{name}</span>;
}
function Photo({ src, className, onFail }: { src: string | undefined; className: string; onFail: (s: string) => void }) {
  if (!src) return null;
  return <img className={className} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => onFail(src)} />;
}
function Item({ icon, title, sub, k }: { icon: string; title: string; sub: string; k: number }) {
  return (
    <div className="lp-item" style={{ ["--k" as string]: k }}>
      <span className="lp-item-ico"><Glyph name={icon} /></span>
      <div><strong>{title}</strong><small>{sub}</small></div>
    </div>
  );
}

function CardFace({ id }: { id: string }) {
  if (id === "opportunites") {
    return (<>
      <div className="lp-pills"><span>Bourse</span><span>Stage</span><span>Formation</span><span>Concours</span></div>
      <Item k={0} icon="school" title="Bourses d’études" sub="Conditions, pays et date limite" />
      <Item k={1} icon="business_center" title="Stages" sub="Organisation et lien de candidature" />
      <Item k={2} icon="workspace_premium" title="Formations" sub="Pour monter en compétences" />
      <div className="lp-src"><Glyph name="verified" />Source officielle vérifiée</div>
    </>);
  }
  if (id === "candidatures") {
    return (<>
      <div className="lp-steps">
        {[["À préparer", "Liste tes pièces"], ["En cours", "Avance à ton rythme"], ["Envoyée", "Attends la réponse"], ["Acceptée", "Bravo !"]].map(([t, d], i) => (
          <div key={t} className={i < 3 ? "done" : ""} style={{ ["--k" as string]: i }}><i /><span><b>{t}</b><small>{d}</small></span></div>
        ))}
      </div>
      <div className="lp-cal" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} className={[3, 8, 11].includes(i) ? "hot" : ""} style={{ ["--k" as string]: i }} />)}</div>
      <div className="lp-src"><Glyph name="event" />Dates à ne pas manquer</div>
    </>);
  }
  if (id === "bibliotheque") {
    return (<>
      <div className="lp-search"><Glyph name="search" />Rechercher une ressource…</div>
      <div className="lp-tiles">{[["Cours", "Tes supports"], ["Livres", "Références"], ["Résumés", "Faits maison"], ["Fiches", "Révisions rapides"]].map(([t, d], i) => <div key={t} style={{ ["--k" as string]: i }}><Glyph name="folder" /><b>{t}</b><small>{d}</small></div>)}</div>
    </>);
  }
  return (<>
    <div className="lp-bubble" style={{ ["--k" as string]: 0 }}>Quelqu’un peut m’expliquer ce chapitre ?</div>
    <div className="lp-bubble me" style={{ ["--k" as string]: 1 }}>Oui, je t’envoie ma fiche.</div>
    <div className="lp-bubble" style={{ ["--k" as string]: 2 }}>Merci, ça m’aide beaucoup !</div>
    <div className="lp-avatars"><i /><i /><i /><span>Groupe d’étude</span><em>Je peux aider</em></div>
  </>);
}

export default function ScrollLanding({ onNavigate }: { onNavigate: (page: PageId, contextId?: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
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
    const cards = all(".lp-card"), chaps = all(".lp-chap"), dots = all(".lp-dots i"), words = all(".lp-w"), fps = all(".lp-fp");
    const steps = all(".lp-step"), stbgs = all(".lp-stbg");
    const shots = all(".lp-shot"), bds = all(".lp-bd"), gchips = all(".lp-gchip"), flips = all(".lp-flip");
    const galBg = q(".lp-gal-bg"), bubble = q(".lp-cursor"), endSec = q(".lp-end"), ctaL = q(".lp-cta-photo.l"), ctaR = q(".lp-cta-photo.r");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(pointer: fine)").matches;

    const io = new IntersectionObserver((entries) => entries.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: 0.12 });
    el.querySelectorAll(".lp-rv").forEach((n) => io.observe(n));

    let sp = 0, mx = 0, my = 0, sx = 0, sy = 0, lastY = 0, raf = 0, vel = 0, px0 = 0, py0 = 0, cx = 0, cy = 0;
    let last = performance.now();
    const onMove = (e: PointerEvent) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; px0 = e.clientX; py0 = e.clientY; };
    addEventListener("pointermove", onMove);
    const mag = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(".button-primary");
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    };
    const unmag = (e: PointerEvent) => { (e.target as HTMLElement).closest<HTMLElement>(".button-primary")?.style.removeProperty("transform"); };
    el.addEventListener("pointermove", mag);
    el.addEventListener("pointerout", unmag);

    const frame = (t: number) => {
      const dt = Math.min(64, t - last); last = t;
      const p = clamp(-hero.getBoundingClientRect().top / (hero.offsetHeight - innerHeight));
      sp = reduce ? p : sp + (p - sp) * (1 - Math.pow(0.88, dt / 16.7));
      if (Math.abs(p - sp) < 0.0002) sp = p;
      sx += (mx - sx) * 0.07; sy += (my - sy) * 0.07;
      vel += ((scrollY - lastY) - vel) * 0.12;
      const skew = reduce ? 0 : clamp(vel * 0.06, -6, 6);
      stage.style.setProperty("--mx", sx.toFixed(3));
      stage.style.setProperty("--my", sy.toFixed(3));

      const s = clamp(innerWidth / 1200, 0.5, 1);
      const e = ease(seg(sp, 0.05, 0.2));
      const x = seg(sp, 0.2, 0.97) * (cards.length - 1);
      const ac = Math.round(x);
      const enter = seg(sp, 0.17, 0.26);
      scene.style.transform = `rotateY(${sx * 9}deg) rotateX(${-sy * 6}deg)`;
      heroPhoto.style.transform = `translate3d(${-sx * 30}px, ${-sy * 20}px, 0) scale(${1 + ease(seg(sp, 0, 0.7)) * 0.16}) rotate(${ease(seg(sp, 0, 1)) * -2}deg)`;
      bds.forEach((b, i) => {
        const v = 1 - clamp(Math.abs(x - i) * 1.3);
        b.style.opacity = String(i === 0 ? Math.max(v, 1 - e) : v * e);
      });
      gchips.forEach((c) => {
        const d = Number(c.dataset.d ?? 1);
        c.style.transform = `translate3d(${-sx * 55 * d}px, ${-sy * 38 * d - ease(seg(sp, 0, 0.4)) * 40 * d}px, 0)`;
        c.style.opacity = String(1 - seg(sp, 0.72, 0.95));
      });
      cards.forEach((card, i) => {
        const d = clamp(x - i, -1.6, 1.6), a = Math.abs(d), m = Math.min(a, 1);
        const tx = lerp(i * 16 * s - 20, -d * 300 * s, e);
        const ty = lerp(-i * 12, a * 26, e);
        const tz = lerp(-i * 30, 130 - a * 260, e);
        const ry = lerp(-24, d * 30, e);
        const rx = lerp(8, 0, e);
        const sc = lerp(0.92, 1.05 - m * 0.14, e);
        card.style.transform = `translate(-50%,-50%) translate3d(${tx}px,${ty}px,${tz}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sc})`;
        card.style.opacity = String(lerp(1, 1 - m * 0.55, e));
        card.style.setProperty("--gx", `${50 + sx * 90}%`);
        card.style.setProperty("--gy", `${40 + sy * 90}%`);
        card.classList.toggle("on", i === ac && e > 0.7 && enter > 0.5);
      });
      const fl = ease(seg(sp, 0, 0.22)), fo = 1 - seg(sp, 0.13, 0.24);
      fps.forEach((f) => {
        const X = Number(f.dataset.x ?? 0), Y = Number(f.dataset.y ?? 0), D = Number(f.dataset.d ?? 1);
        f.style.transform = `translate3d(calc(${X * fl * 46}vw + ${-sx * 36 * D}px), calc(${Y * fl * 40}vh + ${-sy * 24 * D}px), 0) scale(${1 + fl * fl * 1.5 * D}) rotate(${fl * X * 8}deg) skewY(${skew * 0.6}deg)`;
        f.style.filter = `blur(${fl * fl * 5 * D}px)`;
        f.style.opacity = String(fo);
        f.style.visibility = fo > 0 ? "visible" : "hidden";
      });
      const a = seg(sp, 0.05, 0.17);
      intro.style.opacity = String(1 - a);
      intro.style.transform = `translateY(${-a * 50}px)`;
      intro.style.filter = `blur(${a * 10}px)`;
      intro.style.pointerEvents = a < 0.6 ? "auto" : "none";
      chaps.forEach((c, i) => {
        const d = x - i, v = (1 - clamp(Math.abs(d) * 1.7)) * enter;
        c.style.opacity = String(v);
        c.style.transform = `translateY(${-d * 60}px)`;
        c.style.filter = `blur(${(1 - v) * 8}px)`;
        c.style.pointerEvents = v > 0.5 ? "auto" : "none";
      });
      dots.forEach((d, i) => d.classList.toggle("on", i === ac && enter > 0.5));

      const sr = stm.getBoundingClientRect();
      const k = clamp((innerHeight * 0.85 - sr.top) / (sr.height + innerHeight * 0.3));
      words.forEach((w, i) => { const on = k * words.length * 1.15 > i; w.style.opacity = on ? "1" : "0.16"; w.classList.toggle("lit", on); });

      const gp = clamp(-gal.getBoundingClientRect().top / (gal.offsetHeight - innerHeight));
      const maxX = Math.max(0, track.scrollWidth - innerWidth + innerWidth * 0.12);
      track.style.transform = `translate3d(${-gp * maxX}px,0,0)`;
      const rects = shots.map((n) => n.getBoundingClientRect());
      shots.forEach((n, i) => {
        const r = rects[i];
        if (!r) return;
        const off = (r.left + r.width / 2 - innerWidth / 2) / innerWidth;
        n.style.transform = `skewX(${-skew}deg) rotate(${-off * 5}deg) translateY(${Math.abs(off) * 22}px) scale(${1 - Math.min(Math.abs(off), 1.2) * 0.07})`;
        const im = n.querySelector<HTMLElement>("img");
        if (im) im.style.transform = `translate3d(${-off * 70}px,0,0) scale(1.22)`;
      });
      if (galBg) galBg.style.transform = `translate3d(${lerp(14, -46, gp)}vw,-50%,0)`;

      // étapes : les cartes de verre se déplient l'une après l'autre
      const sp2 = clamp(-st.getBoundingClientRect().top / (st.offsetHeight - innerHeight));
      stFill.style.transform = `scaleX(${seg(sp2, 0.08, 0.92)})`;
      steps.forEach((n, i) => {
        const kk = ease(seg(sp2, 0.06 + i * 0.26, 0.34 + i * 0.26));
        n.style.opacity = String(kk);
        n.style.transform = `perspective(1300px) translate3d(0, ${(1 - kk) * 90}px, 0) rotateX(${(1 - kk) * 38}deg) scale(${0.9 + kk * 0.1})`;
      });
      const stIdx = Math.min(steps.length - 1, Math.floor(sp2 * steps.length * 0.999));
      stbgs.forEach((b, i) => { b.style.opacity = i === stIdx ? "1" : "0"; });
      // profils : les cartes de verre se retournent l'une après l'autre
      const pp = clamp(-prof.getBoundingClientRect().top / (prof.offsetHeight - innerHeight));
      profBg.style.transform = `scale(${1.08 + pp * 0.16}) translate3d(${-sx * 20}px, ${-sy * 14}px, 0)`;
      flips.forEach((f, i) => {
        const kk = ease(seg(pp, 0.04 + i * 0.2, 0.36 + i * 0.2));
        f.style.transform = `perspective(1400px) rotateY(${(1 - kk) * 180}deg) translateY(${(1 - kk) * 50}px) translateZ(${kk * 20}px)`;
        f.style.opacity = String(clamp(kk * 4));
      });

      if (bubble) {
        cx += (px0 - cx) * 0.16; cy += (py0 - cy) * 0.16;
        const gr = gal.getBoundingClientRect();
        const inGal = fine && gr.top < innerHeight * 0.5 && gr.bottom > innerHeight * 0.6 && py0 > 0;
        bubble.style.transform = `translate3d(${cx + 18}px, ${cy + 18}px, 0) scale(${inGal ? 1 : 0})`;
      }
      if (endSec && ctaL && ctaR) {
        const er = endSec.getBoundingClientRect();
        const ek = ease(clamp((innerHeight - er.top) / (innerHeight + er.height * 0.4)));
        ctaL.style.transform = `translate3d(${ek * 12}vw, ${(1 - ek) * 60}px, 0)`;
        ctaR.style.transform = `translate3d(${-ek * 12}vw, ${(1 - ek) * -60}px, 0)`;
      }
      const y = scrollY;
      head.classList.toggle("hide", y > lastY && y > 140);
      lastY = y;
      top.style.transform = `scaleX(${clamp(y / Math.max(1, document.documentElement.scrollHeight - innerHeight))})`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener("pointermove", onMove); el.removeEventListener("pointermove", mag); el.removeEventListener("pointerout", unmag); };
  }, []);

  const goTo = (id: string) => (event: { preventDefault: () => void }) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className="lp" ref={root}>
      <div className="lp-curtain" aria-hidden="true"><span className="brand-mark"><Glyph name="auto_awesome" /></span><strong>Student World AI</strong></div>
      <div className="lp-top" aria-hidden="true" />
      <div className="lp-cursor" aria-hidden="true">Défile →</div>
      <header className="lp-head">
        <a className="brand" href="#/accueil" onClick={(e) => e.preventDefault()}>
          <span className="brand-mark"><Glyph name="auto_awesome" /></span><span>Student World AI</span>
        </a>
        <nav aria-label="Navigation du site">
          <a href="#fonctionnalites" onClick={goTo("fonctionnalites")}>Fonctionnalités</a>
          <a href="#etapes" onClick={goTo("etapes")}>Comment ça marche</a>
          <a href="#profils" onClick={goTo("profils")}>Profils</a>
        </nav>
        <div className="acts">
          <button className="button button-secondary" type="button" onClick={() => onNavigate("connexion")}>Se connecter</button>
          <button className="button button-primary" type="button" onClick={() => onNavigate("inscription")}>Créer un compte</button>
        </div>
      </header>

      <section className="lp-hero" id="fonctionnalites">
        <div className="lp-stage">
          <div className="lp-blob b1" /><div className="lp-blob b2" /><div className="lp-blob b3" /><div className="lp-glow" />
          {[0, 1, 2, 3].map((i) => {
            const f = [{ cls: "fp1", x: 0.9, y: -0.7, d: 1.2 }, { cls: "fp2", x: 0.7, y: 0.8, d: 1.7 }, { cls: "fp3", x: -0.3, y: -0.9, d: 0.9 }, { cls: "fp4", x: 1, y: 0.2, d: 1.4 }][i];
            if (!f) return null;
            return <div className={`lp-fp ${f.cls}`} key={f.cls} data-x={f.x} data-y={f.y} data-d={f.d} aria-hidden="true"><Photo className="" src={pick(4 + i)} onFail={fail} /></div>;
          })}
          <div className="lp-copy">
            <div className="lp-intro">
              <span className="landing-tag lp-pop" style={{ animationDelay: "1.3s" }}><Glyph name="public" /> Pour tous les étudiants · Léger sur mobile</span>
              <p className="eyebrow eyebrow-light lp-pop" style={{ animationDelay: "1.4s" }}>Étudier · entreprendre · s’entraider</p>
              <h1 aria-label={TITLE}>{TITLE.split(" ").map((w, i) => (
                <Fragment key={i}><span className="lp-hwm" aria-hidden="true"><span className="lp-hw" style={{ animationDelay: `${1.45 + i * 0.07}s` }}>{w}</span></span>{" "}</Fragment>
              ))}</h1>
              <p className="lp-lead lp-pop" style={{ animationDelay: "2.1s" }}>Bourses, concours, ressources de cours et entraide dans un seul espace, pour les étudiants comme pour les organisations.</p>
              <div className="lp-actions lp-pop" style={{ animationDelay: "2.25s" }}>
                <button className="button button-primary" type="button" onClick={() => onNavigate("inscription")}>Créer mon espace <span aria-hidden="true">→</span></button>
                <a className="landing-secondary-link" href="#etapes" onClick={goTo("etapes")}>Découvrir la plateforme</a>
              </div>
              <span className="lp-hint lp-pop" style={{ animationDelay: "2.5s" }}>Défile pour explorer ↓</span>
            </div>
            {CHAPTERS.map((c) => (
              <div className="lp-chap" key={c.id}>
                <p className="eyebrow">{c.label}</p>
                <h2>{c.title}</h2>
                <p className="lp-lead">{c.text}</p>
                <button className="button button-secondary" type="button" onClick={() => onNavigate(c.page)}>Découvrir <span aria-hidden="true">→</span></button>
              </div>
            ))}
          </div>
          <div className="lp-3d" aria-hidden="true">
            <div className="lp-hero-photo">
              {[0, 1, 2, 3].map((i) => <Photo key={i} className="lp-bd" src={chapterPhoto(CHAPTERS[i]?.id ?? "") ?? pick(i)} onFail={fail} />)}
              <div className="lp-hero-tint" />
            </div>
            <div className="lp-floor" />
            <div className="lp-scene">
              {CHAPTERS.map((c) => (
                <div className="lp-card" key={c.id}>
                  <div className="lp-card-head"><span className="lp-ico"><Glyph name={c.icon} /></span><strong>{c.short}</strong></div>
                  <CardFace id={c.id} />
                </div>
              ))}
            </div>
            <div className="lp-gchip g1" data-d="1.2"><Glyph name="verified" />Source officielle vérifiée</div>
            <div className="lp-gchip g2" data-d="0.8"><Glyph name="devices" />Léger sur mobile</div>
            <div className="lp-gchip g3" data-d="1.5"><Glyph name="language" />Ouvert à tous les pays</div>
          </div>
          <div className="lp-dots" aria-hidden="true"><i /><i /><i /><i /></div>
        </div>
      </section>

      <section className="lp-stm-wrap">
        <p className="eyebrow lp-rv">Un semestre mieux organisé</p>
        <h2 className="lp-stm" aria-label={STATEMENT.join(" ")}>{STATEMENT.map((w, i) => <span className={`lp-w${EMPH.test(w) ? " em" : ""}`} key={i}>{w}</span>)}</h2>
      </section>

      <section className="lp-gal">
        <div className="lp-gal-stage">
          <div className="lp-gal-bg" aria-hidden="true">CAMPUS</div>
          <div className="lp-gal-head"><p className="eyebrow">Vie de campus</p><h2>Étudier, ce n’est jamais seul.</h2></div>
          <div className="lp-track">
            {KEYWORDS.map((k, i) => (
              <figure className="lp-shot" key={k}>
                <div className="lp-shot-img"><Photo className="" src={pick(8 + i)} onFail={fail} /><figcaption><span>0{i + 1}</span>{k}</figcaption></div>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-st" id="etapes">
        <div className="lp-st-stage">
          <div className="lp-st-photo">{[0, 1, 2].map((i) => <Photo key={i} className="lp-stbg" src={pick(12 + i)} onFail={fail} />)}<div className="lp-st-tint" /></div>
          <div className="lp-st-head"><p className="eyebrow">Comment ça marche</p><h2>Trois étapes, et tu avances.</h2></div>
          <div className="lp-st-body">
            <div className="lp-st-line" aria-hidden="true"><i className="lp-st-fill" /></div>
            {STEPS.map((s, i) => (
              <article className="lp-step" key={s.title}><span className="lp-stnum">0{i + 1}</span>
                <div className="lp-st-glass"><span className="lp-ico"><Glyph name={s.icon} /></span><h3>{s.title}</h3><p>{s.text}</p></div></article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-prof" id="profils">
        <div className="lp-prof-stage">
          <div className="lp-prof-photo"><Photo className="lp-prof-bg" src={pick(2)} onFail={fail} /><div className="lp-prof-tint" /></div>
          <div className="lp-prof-head"><p className="eyebrow">Chaque profil, son espace</p><h2>Trois expériences, une seule plateforme.</h2></div>
          <div className="lp-flips">
            {PROFILES.map((pf) => (
              <div className="lp-flip" key={pf.label}>
                <div className="lp-flip-in">
                  <div className="lp-face lp-back"><Glyph name={pf.icon} /></div>
                  <div className="lp-face lp-front">
                    <span className="lp-ico"><Glyph name={pf.icon} /></span>
                    <p className="eyebrow">{pf.label}</p>
                    <h3>{pf.title}</h3>
                    <ul>{pf.items.map((it) => <li key={it}>{it}</li>)}</ul>
                    {pf.cta ? <button className="button button-primary" type="button" onClick={() => onNavigate(pf.page, pf.label === "Organisation" ? "organisation" : undefined)}>{pf.cta} <span aria-hidden="true">→</span></button> : <span className="lp-reserved"><Glyph name="lock" />Accès réservé à l’équipe</span>}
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
        <h2 className="lp-rv">Prêt à entrer sur ton campus ?</h2>
        <div className="lp-rv" style={{ transitionDelay: "120ms" }}><button className="button button-primary lp-shine" type="button" onClick={() => onNavigate("inscription")}>Créer mon espace <span aria-hidden="true">→</span></button></div>
      </section>
      <footer className="landing-footer">Student World AI <span>·</span> Un campus numérique conçu avec et pour les étudiants. <span>·</span> Photos : Pexels et Unsplash.</footer>
    </div>
  );
}
