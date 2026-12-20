import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { addLog, makeId } from "./accounts";
import type { HelpPost, Project, ProjectFile } from "./accounts";
import { getBlob, gunzip, gzip, putBlob, removeBlob, saveBlob, sizeLabel } from "./blobs";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { AudiencePicker } from "./Entraide";
import { Badge, Btn, Empty, Field, Heading, Modal, Notice, Sym, dateLabel } from "./ui";

const MAX_FILE = 50 * 1024 * 1024;
const projectLink = (id: string) => `${window.location.origin}${window.location.pathname}#/espace-travail/${id}`;

export default function WorkspaceHub({ account, shared, update, notify, onNavigate, context }: SpaceProps & { context: string }) {
  const [tab, setTab] = useState<"mine" | "public">("mine");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState("");
  const [help, setHelp] = useState(false);
  const [audience, setAudience] = useState<string[]>([]);
  const project = shared.projects.find((p) => p.id === context) ?? null;
  const mine = shared.projects.filter((p) => p.ownerId === account.id);
  const pub = shared.projects.filter((p) => p.visibility === "Public" && p.ownerId !== account.id);

  // Compresse chaque fichier (gzip, dans le navigateur) puis l'enregistre.
  async function addFiles(target: Project, list: FileList | null) {
    if (!list || list.length === 0) return;
    const added: ProjectFile[] = [];
    for (const file of Array.from(list)) {
      if (file.size > MAX_FILE) { notify(`« ${file.name} » dépasse 50 Mo et a été ignoré.`); continue; }
      setBusy(`Compression de ${file.name}…`);
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const packed = await gzip(file);
      const useGz = packed !== null && packed.size < file.size;
      const id = makeId();
      try { await putBlob(`prj:${id}`, useGz && packed ? packed : file); } catch { notify("Le navigateur n’a pas pu enregistrer un fichier."); continue; }
      added.push({ id, path: rel, size: file.size, packedSize: useGz && packed ? packed.size : file.size, gz: useGz, addedAt: new Date().toISOString() });
    }
    setBusy("");
    if (!added.length) return;
    update((s) => addLog({ ...s, projects: s.projects.map((p) => (p.id === target.id ? { ...p, files: [...added, ...p.files], updatedAt: new Date().toISOString() } : p)) }, account.email, `Projet ${target.name} : ${added.length} fichier(s) ajouté(s)`));
    notify(`${added.length} fichier(s) ajouté(s) et compressé(s).`);
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const p: Project = { id: makeId(), ownerId: account.id, ownerName: account.name, name: v("name"), description: v("description"), field: v("field"), visibility: v("visibility") === "Public" ? "Public" : "Privé", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: [] };
    update((s) => addLog({ ...s, projects: [p, ...s.projects] }, account.email, `Projet créé : ${p.name}`));
    setCreating(false); notify("Projet créé.");
    onNavigate("espace-travail", p.id);
  }
  async function fileDownload(f: ProjectFile) {
    const blob = await getBlob(`prj:${f.id}`);
    if (!blob) { notify("Ce fichier est enregistré sur un autre appareil."); return; }
    saveBlob(f.path.split("/").pop() ?? f.path, f.gz ? await gunzip(blob) : blob);
  }
  async function removeFile(p: Project, f: ProjectFile) {
    await removeBlob(`prj:${f.id}`);
    update((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, files: x.files.filter((y) => y.id !== f.id) } : x)) }));
  }
  async function removeProject(p: Project) {
    if (!window.confirm(`Supprimer le projet « ${p.name} » et ses fichiers ?`)) return;
    for (const f of p.files) await removeBlob(`prj:${f.id}`);
    update((s) => addLog({ ...s, projects: s.projects.filter((x) => x.id !== p.id) }, account.email, `Projet supprimé : ${p.name}`));
    onNavigate("espace-travail");
  }
  function toggleVisibility(p: Project) {
    update((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, visibility: x.visibility === "Public" ? "Privé" : "Public" } : x)) }));
  }
  async function copyLink(p: Project) {
    try { await navigator.clipboard.writeText(projectLink(p.id)); notify("Lien du projet copié."); } catch { notify(projectLink(p.id)); }
  }
  function sendHelp(e: FormEvent<HTMLFormElement>, p: Project) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const post: HelpPost = { id: makeId(), authorId: account.id, authorName: account.name, authorField: account.student?.field ?? "", title: String(f.get("title") ?? "").trim(), detail: String(f.get("detail") ?? "").trim(), audience, projectId: p.id, createdAt: new Date().toISOString(), helpers: [], closed: false };
    if (p.visibility === "Privé") update((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, visibility: "Public" } : x)) }));
    update((s) => addLog({ ...s, posts: [post, ...s.posts] }, account.email, `Demande d’aide sur le projet ${p.name}`));
    setHelp(false); notify("Ta demande a été envoyée aux étudiants concernés.");
    onNavigate("communaute");
  }

  if (context && !project) return <><Heading eyebrow="Espace de travail" title="Projet introuvable" description="Ce projet n’existe plus ou le lien est incorrect." action={<Btn onClick={() => onNavigate("espace-travail")}>Retour</Btn>} /></>;

  if (project) {
    const owner = project.ownerId === account.id;
    const visible = owner || project.visibility === "Public";
    const total = project.files.reduce((n, f) => n + f.size, 0), packed = project.files.reduce((n, f) => n + f.packedSize, 0);
    if (!visible) return <Heading eyebrow="Espace de travail" title="Projet privé" description="Seul son auteur peut le consulter." action={<Btn onClick={() => onNavigate("espace-travail")}>Retour</Btn>} />;
    return (<>
      <Heading eyebrow={`Projet de ${project.ownerName}`} title={project.name} description={project.description || "Aucune description."}
        action={<div className="heading-actions"><Btn kind="quiet" onClick={() => onNavigate("espace-travail")}>← Projets</Btn><Btn kind="secondary" onClick={() => copyLink(project)}>Copier le lien</Btn>{owner && <Btn onClick={() => setHelp(true)}>Demander de l’aide</Btn>}</div>} />
      <section className="stats-grid"><article className="stat-card"><span className="stat-label">Fichiers</span><strong className="stat-value">{project.files.length}</strong><span className="stat-detail">{project.field || "Domaine libre"}</span></article>
        <article className="stat-card"><span className="stat-label">Taille d’origine</span><strong className="stat-value">{sizeLabel(total)}</strong><span className="stat-detail">avant compression</span></article>
        <article className="stat-card"><span className="stat-label">Stockée</span><strong className="stat-value">{sizeLabel(packed)}</strong><span className="stat-detail">{total ? `${Math.max(0, Math.round((1 - packed / total) * 100))} % économisés` : "—"}</span></article>
        <article className="stat-card"><span className="stat-label">Visibilité</span><strong className="stat-value">{project.visibility}</strong><span className="stat-detail">mis à jour le {dateLabel(project.updatedAt)}</span></article></section>
      {owner && <section className="card"><div className="section-title-row"><div><p className="eyebrow">Ajouter</p><h2>Importer ton travail</h2></div><Btn kind="secondary" onClick={() => toggleVisibility(project)}>Rendre {project.visibility === "Public" ? "privé" : "public"}</Btn></div>
        <div className="upload-row"><label className="button button-primary">Importer des fichiers<input className="cache" type="file" multiple onChange={(e: ChangeEvent<HTMLInputElement>) => { void addFiles(project, e.target.files); e.target.value = ""; }} /></label>
          <label className="button button-secondary">Importer un dossier<input className="cache" type="file" multiple {...({ webkitdirectory: "" } as Record<string, string>)} onChange={(e: ChangeEvent<HTMLInputElement>) => { void addFiles(project, e.target.files); e.target.value = ""; }} /></label>
          {busy && <span className="muted">{busy}</span>}</div>
        <p className="muted small">Chaque fichier est compressé dans ton navigateur avant d’être gardé. Le code et le texte se réduisent beaucoup ; les images, vidéos et archives déjà compressées gagnent peu.</p></section>}
      <section className="card"><h2>Fichiers</h2>{project.files.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Fichier</th><th>Taille</th><th>Stockée</th><th /></tr></thead><tbody>
        {project.files.map((f) => <tr key={f.id}><td><Sym>description</Sym> {f.path}</td><td>{sizeLabel(f.size)}</td><td>{sizeLabel(f.packedSize)} {f.gz && <Badge tone="ok">compressé</Badge>}</td><td className="row-actions"><Btn kind="secondary" onClick={() => void fileDownload(f)}>Télécharger</Btn>{owner && <Btn kind="quiet" onClick={() => void removeFile(project, f)}>Retirer</Btn>}</td></tr>)}
      </tbody></table></div> : <Empty icon="folder_open" title="Aucun fichier" text={owner ? "Importe tes fichiers ou un dossier entier pour ne pas perdre ton travail." : "L’auteur n’a pas encore ajouté de fichier."} />}</section>
      {owner && <section className="card"><h2>Zone sensible</h2><Btn kind="danger" onClick={() => void removeProject(project)}>Supprimer le projet</Btn></section>}
      {help && <Modal title="Demander de l’aide sur ce projet" onClose={() => setHelp(false)}>
        <form className="form-stack" onSubmit={(e) => sendHelp(e, project)}>
          <Field label="Ta question"><input name="title" required maxLength={140} defaultValue={`Besoin d’aide sur « ${project.name} »`} /></Field>
          <Field label="Précisions"><textarea name="detail" rows={3} maxLength={600} /></Field>
          <AudiencePicker value={audience} onChange={setAudience} myField={account.student?.field ?? ""} />
          <p className="muted small">Le projet sera rendu public pour que les personnes concernées puissent l’ouvrir avec le lien.</p>
          <div><Btn type="submit">Envoyer</Btn></div></form></Modal>}
    </>);
  }

  const list = tab === "mine" ? mine : pub;
  return (<>
    <Heading eyebrow="Student World AI · Espace de travail" title="Espace de travail" description="Dépose tes projets, garde-les compressés et partage-les pour être aidé." action={<Btn onClick={() => setCreating(true)}>Nouveau projet</Btn>} />
    <div className="filter-row"><button type="button" className={`chip-button ${tab === "mine" ? "on" : ""}`} onClick={() => setTab("mine")}>Mes projets ({mine.length})</button><button type="button" className={`chip-button ${tab === "public" ? "on" : ""}`} onClick={() => setTab("public")}>Projets publics ({pub.length})</button></div>
    {list.length ? <div className="project-grid">{list.map((p, i) => (
      <button type="button" key={p.id} className="project-card" style={{ animationDelay: `${i * 50}ms` }} onClick={() => onNavigate("espace-travail", p.id)}>
        <span className="category-icon"><Sym>folder_special</Sym></span><strong>{p.name}</strong><p>{p.description || "Sans description"}</p>
        <small>{p.files.length} fichier(s) · {p.visibility}{tab === "public" ? ` · ${p.ownerName}` : ""}</small></button>))}</div>
      : <section className="card"><Empty icon="folder_special" title={tab === "mine" ? "Aucun projet" : "Aucun projet public"} text={tab === "mine" ? "Crée un projet ou importe un dossier existant pour le garder au même endroit." : "Les projets rendus publics apparaîtront ici."} action={tab === "mine" ? <Btn onClick={() => setCreating(true)}>Nouveau projet</Btn> : undefined} /></section>}
    {creating && <Modal title="Nouveau projet" onClose={() => setCreating(false)}>
      <form className="form-stack" onSubmit={(e) => void create(e)}>
        <Field label="Nom du projet"><input name="name" required maxLength={100} /></Field>
        <Field label="Description"><textarea name="description" rows={3} maxLength={500} /></Field>
        <Field label="Domaine"><select name="field" defaultValue={account.student?.field ?? "Autre"}>{FAMILIES.map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label="Visibilité"><select name="visibility" defaultValue="Privé"><option>Privé</option><option>Public</option></select></Field>
        <div><Btn type="submit">Créer</Btn></div></form></Modal>}
    <Notice>Dans cette version locale, les fichiers restent sur cet appareil. Avec le stockage serveur, tes projets seront accessibles partout.</Notice>
  </>);
}
