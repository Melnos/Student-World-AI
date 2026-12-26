import { useEffect, useMemo, useState } from "react";
import { ACHIEVEMENTS, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import { getLangSummary, loadLangState, saveLangState } from "./languageCurriculum";
import { Avatar, Btn, CountUp, Heading, Notice, Sym } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

const BRANCHES = ["Bibliothèque", "Langues", "Espace de travail", "Entraide", "Messages", "Candidatures"];
const seenKey = (id: string) => `student-world-ai.achievements.${id}`;
const shopKey = (id: string) => `student-world-ai.xpshop.${id}`;

type ShopItem = {
  id: string;
  title: string;
  desc: string;
  cost: number;
  icon: string;
  repeatable?: boolean;
};

const SHOP_ITEMS: ShopItem[] = [
  { id: "hearts-refill", title: "Recharge de 5 vies", desc: "Remonte instantanément tes vies dans le parcours de langues.", cost: 30, icon: "favorite", repeatable: true },
  { id: "streak-freeze", title: "Gel de série (Langues)", desc: "Protège ta série quotidienne si tu manques une journée.", cost: 60, icon: "ac_unit", repeatable: true },
  { id: "badge-star", title: "Badge Étoile Pioneer", desc: "Ajoute une distinction rare à ton profil de progression.", cost: 180, icon: "star" },
  { id: "theme-sunset", title: "Bonus Essai Premium (7 jours)", desc: "Aperçu d’abonnement étudiant (débloqué grâce à tes efforts).", cost: 300, icon: "workspace_premium" },
];

type ShopRecord = { spent: number; owned: string[]; history: { id: string; title: string; cost: number; at: string }[] };

function loadShop(accountId: string): ShopRecord {
  try {
    const raw = window.localStorage.getItem(shopKey(accountId));
    return raw ? (JSON.parse(raw) as ShopRecord) : { spent: 0, owned: [], history: [] };
  } catch {
    return { spent: 0, owned: [], history: [] };
  }
}

function saveShop(accountId: string, rec: ShopRecord): void {
  try { window.localStorage.setItem(shopKey(accountId), JSON.stringify(rec)); } catch { /* ignore */ }
}

export function AdvancementToasts({ account, shared, applications, enabled }: { account: Account; shared: Shared; applications: number; enabled: boolean }) {
  const { language } = useLanguage();
  const [queue, setQueue] = useState<string[]>([]);
  const langSummary = getLangSummary(account.id);
  const unlocked = ACHIEVEMENTS.filter((a) => a.test(statsFor(shared, account, applications, langSummary))).map((a) => a.id);
  const signature = unlocked.join(",");
  useEffect(() => {
    let seen: string[] | null = null;
    try { const raw = window.localStorage.getItem(seenKey(account.id)); seen = raw ? (JSON.parse(raw) as string[]) : null; } catch { seen = null; }
    const fresh = seen === null ? [] : unlocked.filter((id) => !seen?.includes(id));
    try { window.localStorage.setItem(seenKey(account.id), JSON.stringify(unlocked)); } catch { /* ignoré */ }
    if (fresh.length && enabled) setQueue((q) => [...q, ...fresh]);
  }, [account.id, signature, enabled]);
  const current = queue[0] ? ACHIEVEMENTS.find((a) => a.id === queue[0]) : undefined;
  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setQueue((q) => q.slice(1)), 5200);
    return () => window.clearTimeout(timer);
  }, [current]);
  if (!current) return null;
  return (
    <div className="advancement" role="status" key={current.id}>
      <span className="advancement-icon"><Sym>{current.icon}</Sym></span>
      <div><small>{t("progressUnlocked", language)}</small><strong>{current.title}</strong></div>
    </div>
  );
}

export function ProgressionPage({
  account,
  shared,
  applications,
  notify,
}: {
  account: Account;
  shared: Shared;
  applications: number;
  notify?: (msg: string) => void;
}) {
  const langSummary = useMemo(() => getLangSummary(account.id), [account.id]);
  const stats = statsFor(shared, account, applications, langSummary);
  const earnedPoints = totalPoints(stats);
  const [shop, setShop] = useState<ShopRecord>(() => loadShop(account.id));
  const [filled, setFilled] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [tab, setTab] = useState<"tree" | "shop" | "rules">("tree");

  const availablePoints = Math.max(0, earnedPoints - shop.spent);
  const level = Math.floor(earnedPoints / 100) + 1;
  const into = earnedPoints % 100;

  useEffect(() => {
    const timer = window.setTimeout(() => setFilled(true), 120);
    return () => window.clearTimeout(timer);
  }, []);

  const unlockedSet = useMemo(() => {
    const set = new Set<string>();
    for (const a of ACHIEVEMENTS) {
      const prereqOk = !a.prereqId || set.has(a.prereqId);
      if (prereqOk && a.test(stats)) set.add(a.id);
    }
    return set;
  }, [stats]);

  const detail = ACHIEVEMENTS.find((a) => a.id === activeId);
  const detailPrereq = detail?.prereqId ? ACHIEVEMENTS.find((a) => a.id === detail.prereqId) : undefined;
  const detailUnlocked = detail ? unlockedSet.has(detail.id) : false;
  const detailProg = detail ? detail.progress(stats) : null;

  const buy = (item: ShopItem) => {
    if (availablePoints < item.cost) {
      notify?.(`Il te manque ${item.cost - availablePoints} XP pour acheter « ${item.title} ».`);
      return;
    }
    if (!item.repeatable && shop.owned.includes(item.id)) return;
    if (item.id === "hearts-refill") {
      const ls = loadLangState(account.id);
      saveLangState(account.id, { ...ls, hearts: 5, lastHeartLossAt: 0 });
    } else if (item.id === "streak-freeze") {
      const ls = loadLangState(account.id);
      saveLangState(account.id, { ...ls, streakFreezes: ls.streakFreezes + 1 });
    }
    const next: ShopRecord = {
      spent: shop.spent + item.cost,
      owned: item.repeatable || shop.owned.includes(item.id) ? shop.owned : [...shop.owned, item.id],
      history: [{ id: item.id, title: item.title, cost: item.cost, at: new Date().toISOString() }, ...shop.history].slice(0, 20),
    };
    setShop(next);
    saveShop(account.id, next);
    notify?.(`Débloqué : ${item.title} !`);
  };

  return (
    <>
      <Heading
        eyebrow="Student World AI · Progression"
        title="Arbre de compétences & points"
        description="Pars de ton profil tout en bas et débloque chaque branche étape par étape grâce à un travail régulier."
      />

      <section className="level-hero">
        <div className="level-ring" style={{ ["--p" as string]: filled ? into / 100 : 0 }}>
          <div><small>Niveau</small><strong className="tabular-nums"><CountUp value={level} /></strong></div>
        </div>
        <div className="level-info">
          <div className="level-numbers">
            <div><strong className="tabular-nums"><CountUp value={earnedPoints} /></strong><span>XP cumulés</span></div>
            <div><strong className="tabular-nums"><CountUp value={availablePoints} /></strong><span>XP disponibles</span></div>
            <div><strong className="tabular-nums"><CountUp value={unlockedSet.size} />/{ACHIEVEMENTS.length}</strong><span>Compétences</span></div>
          </div>
          <div className="level-bar"><i style={{ width: filled ? `${into}%` : "0%" }} /></div>
          <p className="muted small">Plus que {100 - into} XP pour atteindre le niveau {level + 1}.</p>
        </div>
      </section>

      <div className="filter-row">
        <button type="button" className={`chip-button ${tab === "tree" ? "on" : ""}`} onClick={() => setTab("tree")}>Arbre généalogique</button>
        <button type="button" className={`chip-button ${tab === "shop" ? "on" : ""}`} onClick={() => setTab("shop")}>Boutique XP ({availablePoints})</button>
        <button type="button" className={`chip-button ${tab === "rules" ? "on" : ""}`} onClick={() => setTab("rules")}>Comment gagner des XP</button>
      </div>

      {tab === "tree" && (
        <section className="card skill-tree-card">
          <p className="eyebrow">Déblocage progressif et exigeant</p>
          <h2>Ton arbre généalogique de compétences</h2>

          <div className="family-tree">
            {/* Upper branches (Tier 3 at top → Tier 1 near root) */}
            <div className="ft-branches">
              {BRANCHES.map((branch) => {
                const nodes = [...ACHIEVEMENTS.filter((a) => a.branch === branch)].sort((a, b) => b.tier - a.tier);
                return (
                  <div className="ft-branch" key={branch}>
                    <span className="ft-branch-title">{branch}</span>
                    <div className="ft-column">
                      {nodes.map((node, idx) => {
                        const unlocked = unlockedSet.has(node.id);
                        const prereqMet = !node.prereqId || unlockedSet.has(node.prereqId);
                        const prog = node.progress(stats);
                        const pct = prog.target > 0 ? Math.min(100, Math.round((prog.current / prog.target) * 100)) : 0;
                        return (
                          <div className="ft-node-wrap" key={node.id}>
                            <button
                              type="button"
                              className={`ft-node ${unlocked ? "is-unlocked" : prereqMet ? "is-active" : "is-locked"} ${node.rare ? "is-rare" : ""} ${activeId === node.id ? "is-selected" : ""}`}
                              onClick={() => setActiveId(activeId === node.id ? "" : node.id)}
                            >
                              <span className="ft-node-icon">
                                <Sym>{unlocked ? node.icon : prereqMet ? node.icon : "lock"}</Sym>
                              </span>
                              <span className="ft-node-meta">
                                <strong>{node.title}</strong>
                                <small className="tabular-nums">{unlocked ? "Acquis" : `${prog.current}/${prog.target}`}</small>
                              </span>
                              {!unlocked && prereqMet && (
                                <span className="ft-mini-bar"><i style={{ width: `${pct}%` }} /></span>
                              )}
                            </button>
                            {idx < nodes.length - 1 && (
                              <div className={`ft-stem ${unlockedSet.has(nodes[idx + 1]!.id) ? "is-lit" : ""}`} aria-hidden="true" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Root trunk connecting all branches down to YOU */}
            <div className="ft-trunk" aria-hidden="true" />
            <div className="ft-root">
              <Avatar name={account.name} photo={account.photo} size={52} />
              <div>
                <strong>{account.name}</strong>
                <small>{account.email}</small>
                <small className="ft-root-id">ID : {account.id.slice(0, 10)}</small>
              </div>
              {shop.owned.includes("badge-star") && (
                <span className="ft-root-star" title="Badge Étoile Pioneer"><Sym>star</Sym></span>
              )}
            </div>
          </div>

          {detail && detailProg ? (
            <div className="ft-detail">
              <div className="ft-detail-head">
                <span className="ft-node-icon"><Sym>{detailUnlocked ? detail.icon : "lock"}</Sym></span>
                <div>
                  <strong>{detail.title}{detail.rare ? " · Compétence rare" : ""}</strong>
                  <p className="muted small">{detail.text}</p>
                </div>
              </div>
              <p className="small">
                Objectif : <strong>{detail.requirement}</strong> ({detailProg.current} / {detailProg.target})
                {detailPrereq && !unlockedSet.has(detailPrereq.id) ? ` · Débloque d’abord « ${detailPrereq.title} »` : ""}
              </p>
              <div className="duo-bar"><i style={{ width: `${Math.min(100, Math.round((detailProg.current / Math.max(1, detailProg.target)) * 100))}%` }} /></div>
            </div>
          ) : (
            <p className="muted small" style={{ marginTop: 12 }}>
              Clique sur n’importe quel nœud de l’arbre pour voir ses conditions exactes et son prérequis.
            </p>
          )}
        </section>
      )}

      {tab === "shop" && (
        <section className="card">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Récompenses concrètes</p>
              <h2>Boutique de points XP</h2>
            </div>
            <strong className="tabular-nums">{availablePoints} XP disponibles</strong>
          </div>
          <div className="xp-shop-grid">
            {SHOP_ITEMS.map((item) => {
              const owned = !item.repeatable && shop.owned.includes(item.id);
              const canBuy = availablePoints >= item.cost && !owned;
              return (
                <article className="xp-shop-item" key={item.id}>
                  <span className="xp-shop-icon"><Sym>{item.icon}</Sym></span>
                  <div>
                    <h3>{item.title}</h3>
                    <p className="muted small">{item.desc}</p>
                  </div>
                  <div className="xp-shop-foot">
                    <strong className="tabular-nums">{item.cost} XP</strong>
                    <Btn kind={owned ? "secondary" : "primary"} disabled={!canBuy} onClick={() => buy(item)}>
                      {owned ? "Débloqué ✓" : "Échanger"}
                    </Btn>
                  </div>
                </article>
              );
            })}
          </div>
          {shop.history.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <p className="eyebrow">Derniers échanges</p>
              <ul className="xp-history">
                {shop.history.slice(0, 5).map((h, i) => (
                  <li key={`${h.id}-${i}`}><span>{h.title}</span><strong className="tabular-nums">-{h.cost} XP</strong></li>
                ))}
              </ul>
            </div>
          )}
          <Notice>
            Les abonnements payants réels seront activés lorsque la facturation sera connectée ; pour l’instant tu peux déjà utiliser tes XP pour recharger tes vies, geler ta série et débloquer le badge Étoile.
          </Notice>
        </section>
      )}

      {tab === "rules" && (
        <section className="card">
          <h2>Barème exigeant des XP</h2>
          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                <tr><td>Document déposé dans la Bibliothèque</td><td className="tabular-nums">+10 XP</td></tr>
                <tr><td>Leçon interactive de langues terminée</td><td className="tabular-nums">+20 à +45 XP</td></tr>
                <tr><td>Projet créé dans Mon espace</td><td className="tabular-nums">+15 XP</td></tr>
                <tr><td>Aide concrète apportée en Entraide</td><td className="tabular-nums">+10 XP</td></tr>
                <tr><td>Candidature suivie sérieusement</td><td className="tabular-nums">+6 XP</td></tr>
                <tr><td>Question d’entraide publiée</td><td className="tabular-nums">+4 XP</td></tr>
                <tr><td>Fichier rangé / Livre enregistré</td><td className="tabular-nums">+2 XP</td></tr>
                <tr><td>Profil complet (photo + téléphone + bio)</td><td className="tabular-nums">+20 XP</td></tr>
                <tr><td>Message envoyé (plafonné à 60)</td><td className="tabular-nums">+1 XP</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}