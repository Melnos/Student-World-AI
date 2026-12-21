import { useEffect, useState } from "react";
import { ACHIEVEMENTS, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import { CountUp, Heading, Notice, Sym } from "./ui";

const BRANCHES = ["Bibliothèque", "Espace de travail", "Entraide", "Messages", "Candidatures", "Profil"];
const seenKey = (id: string) => `student-world-ai.achievements.${id}`;

// Fenêtres « Progrès acquis » : une par nouveau progrès débloqué.
export function AdvancementToasts({ account, shared, applications, enabled }: { account: Account; shared: Shared; applications: number; enabled: boolean }) {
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
      <div><small>Progrès acquis !</small><strong>{current.title}</strong></div>
    </div>
  );
}

export function ProgressionPage({ account, shared, applications }: { account: Account; shared: Shared; applications: number }) {
  const stats = statsFor(shared, account, applications);
  const points = totalPoints(stats);
  const level = Math.floor(points / 50) + 1;
  const into = points % 50;
  const [filled, setFilled] = useState(false);
  const [active, setActive] = useState("");
  useEffect(() => { const t = window.setTimeout(() => setFilled(true), 120); return () => window.clearTimeout(t); }, []);
  const unlocked = ACHIEVEMENTS.filter((a) => a.test(stats));
  const detail = ACHIEVEMENTS.find((a) => a.id === active);
  return (<>
    <Heading eyebrow="Student World AI · Progression" title="Ta progression" description="Chaque dépôt, projet, coup de main et candidature te rapporte des points." />
    <section className="level-hero">
      <div className="level-ring" style={{ ["--p" as string]: filled ? into / 50 : 0 }}><div><small>Niveau</small><strong><CountUp value={level} /></strong></div></div>
      <div className="level-info">
        <div className="level-numbers"><div><strong><CountUp value={points} /></strong><span>points au total</span></div><div><strong><CountUp value={points} /></strong><span>points disponibles</span></div><div><strong><CountUp value={unlocked.length} />/{ACHIEVEMENTS.length}</strong><span>progrès acquis</span></div></div>
        <div className="level-bar" aria-label={`${into} points sur 50 pour le niveau suivant`}><i style={{ width: filled ? `${(into / 50) * 100}%` : "0%" }} /></div>
        <p className="muted small">Encore {50 - into} points pour le niveau {level + 1}. Les points obtenus au total restent sur ton profil.</p>
        <button type="button" className="button button-secondary" disabled title="Bientôt disponible">Convertir mes points en Premium · bientôt</button>
      </div>
    </section>
    <section className="card"><p className="eyebrow">Arbre des progrès</p><h2>Débloque chaque branche</h2>
      <div className="tree">{BRANCHES.map((branch, b) => {
        const nodes = ACHIEVEMENTS.filter((a) => a.branch === branch);
        return (<div className="branch" key={branch} style={{ animationDelay: `${b * 90}ms` }}><h3>{branch}</h3>
          {nodes.map((a, i) => { const ok = a.test(stats); return (
            <div className="node-wrap" key={a.id}>{i > 0 && <span className={`link ${ok ? "on" : ""}`} />}
              <button type="button" className={`node ${ok ? "on" : ""}`} aria-label={`${a.title} : ${ok ? "acquis" : "à débloquer"}`} onClick={() => setActive(a.id === active ? "" : a.id)}><Sym>{ok ? a.icon : "lock"}</Sym></button>
              <span className="node-label">{a.title}</span></div>); })}</div>);
      })}</div>
      {detail ? <Notice>{detail.title} : {detail.text} {detail.test(stats) ? "Acquis." : "Pas encore débloqué."}</Notice> : <p className="muted small">Touche un progrès pour voir ce qu’il faut faire.</p>}
    </section>
    <section className="card"><h2>Comment gagner des points</h2><div className="table-wrap"><table className="data-table"><tbody>
      <tr><td>Déposer un document dans la bibliothèque</td><td>+10</td></tr><tr><td>Créer un projet</td><td>+20</td></tr><tr><td>Ajouter un fichier à un projet</td><td>+2</td></tr>
      <tr><td>Proposer ton aide</td><td>+10</td></tr><tr><td>Poser une demande d’aide</td><td>+5</td></tr><tr><td>Suivre une candidature</td><td>+5</td></tr><tr><td>Compléter ton profil (photo et téléphone)</td><td>+20</td></tr></tbody></table></div></section>
  </>);
}
