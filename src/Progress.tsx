import { useEffect, useState } from "react";
import { ACHIEVEMENTS, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import { CountUp, Heading, Notice, Sym } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

const BRANCHES = ["Bibliothèque", "Espace de travail", "Entraide", "Messages", "Candidatures", "Profil"];
const seenKey = (id: string) => `student-world-ai.achievements.${id}`;
const branchKey = (branch: string) => `progressBranch${BRANCHES.indexOf(branch)}`;
const achievementKey = (id: string, type: "Title" | "Text") => `achievement${type}_${id}`;

export function AdvancementToasts({ account, shared, applications, enabled }: { account: Account; shared: Shared; applications: number; enabled: boolean }) {
  const { language } = useLanguage();
  const [queue, setQueue] = useState<string[]>([]);
  const unlocked = ACHIEVEMENTS.filter((a) => a.test(statsFor(shared, account, applications))).map((a) => a.id);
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
    const t = window.setTimeout(() => setQueue((q) => q.slice(1)), 5200);
    return () => window.clearTimeout(t);
  }, [current]);
  if (!current) return null;
  return (
    <div className="advancement" role="status" key={current.id}>
      <span className="advancement-icon"><Sym>{current.icon}</Sym></span>
      <div><small>{t("progressUnlocked", language)}</small><strong>{t(achievementKey(current.id, "Title"), language)}</strong></div>
    </div>
  );
}

export function ProgressionPage({ account, shared, applications }: { account: Account; shared: Shared; applications: number }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const stats = statsFor(shared, account, applications);
  const points = totalPoints(stats);
  const level = Math.floor(points / 50) + 1;
  const into = points % 50;
  const [filled, setFilled] = useState(false);
  const [active, setActive] = useState("");
  useEffect(() => { const t = window.setTimeout(() => setFilled(true), 120); return () => window.clearTimeout(t); }, []);
  const unlocked = ACHIEVEMENTS.filter((a) => a.test(stats));
  const detail = ACHIEVEMENTS.find((a) => a.id === active);
  return (
    <>
      <Heading eyebrow={`Student World AI · ${tr("progressTitle")}`} title={tr("progressYourProgress")} description={tr("progressDescription")} />
      <section className="level-hero">
        <div className="level-ring" style={{ ["--p" as string]: filled ? into / 50 : 0 }}><div><small>{tr("progressLevel")}</small><strong><CountUp value={level} /></strong></div></div>
        <div className="level-info">
          <div className="level-numbers"><div><strong><CountUp value={points} /></strong><span>{tr("progressTotalPoints")}</span></div><div><strong><CountUp value={Math.round((into / 50) * 100)} />%</strong><span>{language === "fr" ? "Vers le niveau suivant" : "To next level"}</span></div><div><strong><CountUp value={unlocked.length} />/{ACHIEVEMENTS.length}</strong><span>{tr("progressUnlockedCount")}</span></div></div>
          <div className="level-bar" aria-label={tr("progressBarLabel").replace("{points}", String(into))}><i style={{ width: filled ? `${(into / 50) * 100}%` : "0%" }} /></div>
          <p className="muted small">{tr("progressPointsToNext").replace("{points}", String(50 - into)).replace("{level}", String(level + 1))}</p>
          <button type="button" className="button button-secondary" disabled title={tr("progressComingSoon")}>{tr("progressPremiumComingSoon")}</button>
        </div>
      </section>
      <section className="card"><p className="eyebrow">{tr("progressTree")}</p><h2>{tr("progressUnlockBranches")}</h2>
        <div className="tree-view">
          {BRANCHES.map((branch, b) => {
            const nodes = ACHIEVEMENTS.filter((a) => a.branch === branch);
            return (
              <div className="branch" key={branch} style={{ animationDelay: `${b * 90}ms` }}>
                <h3>{tr(branchKey(branch))}</h3>
                <div className="branch-nodes">
                  {nodes.map((a, i) => {
                    const ok = a.test(stats);
                    return (
                      <div className="node-item" key={a.id}>
                        {i > 0 && <div className={`branch-connector ${ok ? "on" : ""}`} />}
                        <button type="button" className={`node ${ok ? "on" : ""}`} aria-label={`${t(achievementKey(a.id, "Title"), language)}: ${ok ? tr("progressUnlocked") : tr("progressLocked")}`} onClick={() => setActive(a.id === active ? "" : a.id)}>
                          <Sym>{ok ? a.icon : "lock"}</Sym>
                        </button>
                        <span className="node-label">{t(achievementKey(a.id, "Title"), language)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {detail ? <Notice>{t(achievementKey(detail.id, "Title"), language)} : {t(achievementKey(detail.id, "Text"), language)} {detail.test(stats) ? tr("progressStatusUnlocked") : tr("progressStatusLocked")}</Notice> : <p className="muted small">{tr("progressTapHint")}</p>}
      </section>
      <section className="card"><h2>{tr("progressHowToEarn")}</h2><div className="table-wrap"><table className="data-table"><tbody>
        <tr><td>{tr("progressEarnDeposit")}</td><td>+5</td></tr><tr><td>{tr("progressEarnProject")}</td><td>+10</td></tr><tr><td>{tr("progressEarnFile")}</td><td>+1</td></tr>
        <tr><td>{tr("progressEarnHelp")}</td><td>+5</td></tr><tr><td>{tr("progressEarnRequest")}</td><td>+3</td></tr><tr><td>{tr("progressEarnApplication")}</td><td>+3</td></tr><tr><td>{tr("progressEarnProfile")}</td><td>+10</td></tr></tbody></table></div></section>
    </>
  );
}