import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { addLog, makeId, prefsOf } from "./accounts";
import type { HelpPost, LibraryItem, Project, ProjectFile } from "./accounts";
import { getBlob, gunzip, gzip, putBlob, removeBlob, saveBlob, sizeLabel } from "./blobs";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { AudiencePicker } from "./Entraide";
import { LibraryReaderModal } from "./Library";
import { Badge, Btn, Empty, Field, Heading, Modal, Notice, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

const MAX_FILE = 50 * 1024 * 1024;
const projectLink = (id: string) => `${window.location.origin}${window.location.pathname}#/espace-travail/${id}`;

export default function WorkspaceHub({ account, shared, update, notify, onNavigate, context }: SpaceProps & { context: string }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const [tab, setTab] = useState<"mine" | "public" | "saved">("mine");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState("");
  const [help, setHelp] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [audience, setAudience] = useState<string[]>([]);
  const [readingItem, setReadingItem] = useState<LibraryItem | null>(null);
  const project = shared.projects.find((p) => p.id === context) ?? null;
  const mine = shared.projects.filter((p) => p.ownerId === account.id);
  const pub = shared.projects.filter((p) => p.visibility === "Public" && p.ownerId !== account.id);
  const savedIds = prefsOf(account).savedLibraryIds ?? [];
  const savedBooks = shared.library.filter((item) => savedIds.includes(item.id));
  const visibilityLabel = (visibility: Project["visibility"]) => tr(visibility === "Public" ? "workspacePublic" : "workspacePrivate");
  const fieldLabel = (field: string) => {
    const index = FAMILIES.indexOf(field);
    return index < 0 ? field : tr(`authFieldOption${index}`);
  };

  // Compresse chaque fichier (gzip, dans le navigateur) puis l'enregistre.
  async function addFiles(target: Project, list: FileList | null) {
    if (!list || list.length === 0) return;
    const added: ProjectFile[] = [];
    for (const file of Array.from(list)) {
      if (file.size > MAX_FILE) { notify(tr("workspaceFileTooLarge").replace("{file}", file.name)); continue; }
      setBusy(tr("workspaceCompressing").replace("{file}", file.name));
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const packed = await gzip(file);
      const useGz = packed !== null && packed.size < file.size;
      const id = makeId();
      try { await putBlob(`prj:${id}`, useGz && packed ? packed : file); } catch { notify(tr("workspaceSaveFileFailed")); continue; }
      added.push({ id, path: rel, size: file.size, packedSize: useGz && packed ? packed.size : file.size, gz: useGz, addedAt: new Date().toISOString() });
    }
    setBusy("");
    if (!added.length) return;
    update((s) => addLog({ ...s, projects: s.projects.map((p) => (p.id === target.id ? { ...p, files: [...added, ...p.files], updatedAt: new Date().toISOString() } : p)) }, account.email, `Projet ${target.name} : ${added.length} fichier(s) ajouté(s)`));
    notify(tr("workspaceFilesAdded").replace("{count}", String(added.length)));
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const p: Project = { id: makeId(), ownerId: account.id, ownerName: account.name, name: v("name"), description: v("description"), field: v("field"), visibility: v("visibility") === "Public" ? "Public" : "Privé", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: [] };
    update((s) => addLog({ ...s, projects: [p, ...s.projects] }, account.email, `Projet créé : ${p.name}`));
    setCreating(false); notify(tr("workspaceProjectCreated"));
    onNavigate("espace-travail", p.id);
  }
  async function fileDownload(f: ProjectFile) {
    const blob = await getBlob(`prj:${f.id}`);
    if (!blob) { notify(tr("workspaceFileOnAnotherDevice")); return; }
    saveBlob(f.path.split("/").pop() ?? f.path, f.gz ? await gunzip(blob) : blob);
  }
  async function removeFile(p: Project, f: ProjectFile) {
    await removeBlob(`prj:${f.id}`);
    update((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, files: x.files.filter((y) => y.id !== f.id) } : x)) }));
  }
  async function removeProject(p: Project) {
    for (const f of p.files) await removeBlob(`prj:${f.id}`);
    update((s) => addLog({ ...s, projects: s.projects.filter((x) => x.id !== p.id) }, account.email, `Projet supprimé : ${p.name}`));
    setConfirmDelete(false);
    onNavigate("espace-travail");
  }
  async function removeSavedBook(item: LibraryItem) {
    await removeBlob(`savedlib:${item.id}`);
    update((s) => ({
      ...s,
      accounts: s.accounts.map((a) =>
        a.id === account.id ? { ...a, prefs: { ...(a.prefs ?? {}), savedLibraryIds: savedIds.filter((id) => id !== item.id) } } : a,
      ),
    }));
    notify("Document retiré de ta bibliothèque.");
  }
  function toggleVisibility(p: Project) {
    update((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, visibility: x.visibility === "Public" ? "Privé" : "Public" } : x)) }));
  }
  async function copyLink(p: Project) {
    try { await navigator.clipboard.writeText(projectLink(p.id)); notify(tr("workspaceLinkCopied")); } catch { notify(projectLink(p.id)); }
  }
  function sendHelp(e: FormEvent<HTMLFormElement>, p: Project) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const post: HelpPost = { id: makeId(), authorId: account.id, authorName: account.name, authorField: account.student?.field ?? "", title: String(f.get("title") ?? "").trim(), detail: String(f.get("detail") ?? "").trim(), audience, projectId: p.id, createdAt: new Date().toISOString(), helpers: [], closed: false };
    update((s) => addLog({
      ...s,
      projects: p.visibility === "Privé" ? s.projects.map((x) => (x.id === p.id ? { ...x, visibility: "Public" } : x)) : s.projects,
      posts: [post, ...s.posts],
    }, account.email, `Demande d’aide sur le projet ${p.name}`));
    setHelp(false); notify(tr("workspaceHelpSent"));
    onNavigate("communaute");
  }

  if (context && !project) return <><Heading eyebrow={tr("workspaceTitle")} title={tr("workspaceProjectNotFound")} description={tr("workspaceProjectNotFoundDescription")} action={<Btn onClick={() => onNavigate("espace-travail")}>{tr("workspaceBack")}</Btn>} /></>;

  if (project) {
    const owner = project.ownerId === account.id;
    const visible = owner || project.visibility === "Public";
    const total = project.files.reduce((n, f) => n + f.size, 0), packed = project.files.reduce((n, f) => n + f.packedSize, 0);
    if (!visible) return <Heading eyebrow={tr("workspaceTitle")} title={tr("workspacePrivateProject")} description={tr("workspacePrivateProjectDescription")} action={<Btn onClick={() => onNavigate("espace-travail")}>{tr("workspaceBack")}</Btn>} />;
    return (<>
      <div className="ws-folder-nav">
        <button type="button" className="ws-back-btn" onClick={() => onNavigate("espace-travail")}>
          <Sym>arrow_back</Sym> <span>{tr("workspaceProjects")}</span>
        </button>
        <Badge tone={project.visibility === "Public" ? "ok" : "neutral"}>{visibilityLabel(project.visibility)}</Badge>
      </div>
      <Heading
        eyebrow={tr("workspaceOwnedBy").replace("{name}", project.ownerName)}
        title={project.name}
        description={project.description || tr("workspaceNoDescription")}
        action={
          <div className="heading-actions">
            <Btn kind="secondary" onClick={() => copyLink(project)}><Sym>link</Sym> {tr("workspaceCopyLink")}</Btn>
            {owner && <Btn onClick={() => setHelp(true)}><Sym>help</Sym> {tr("workspaceAskForHelp")}</Btn>}
          </div>
        }
      />
      <section className="stats-grid ws-folder-stats">
        <article className="stat-card">
          <span className="stat-icon"><Sym>description</Sym></span>
          <span className="stat-label">{tr("workspaceFiles")}</span>
          <strong className="stat-value">{project.files.length}</strong>
          <span className="stat-detail">{project.field ? fieldLabel(project.field) : tr("workspaceAnyField")}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>folder_zip</Sym></span>
          <span className="stat-label">{tr("workspaceOriginalSize")}</span>
          <strong className="stat-value">{sizeLabel(total)}</strong>
          <span className="stat-detail">{tr("workspaceBeforeCompression")}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>compress</Sym></span>
          <span className="stat-label">{tr("workspaceStoredSize")}</span>
          <strong className="stat-value">{sizeLabel(packed)}</strong>
          <span className="stat-detail">{total ? tr("workspaceSavedPercent").replace("{percent}", String(Math.max(0, Math.round((1 - packed / total) * 100)))) : "—"}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>{project.visibility === "Public" ? "public" : "lock"}</Sym></span>
          <span className="stat-label">{tr("workspaceVisibility")}</span>
          <strong className="stat-value">{visibilityLabel(project.visibility)}</strong>
          <span className="stat-detail">{tr("workspaceUpdatedOn").replace("{date}", dateLabel(project.updatedAt, language))}</span>
        </article>
      </section>
      {owner && (
        <section className="card ws-import-card">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">{tr("workspaceAdd")}</p>
              <h2>{tr("workspaceImportWork")}</h2>
            </div>
            <Btn kind="secondary" onClick={() => toggleVisibility(project)}>
              <Sym>{project.visibility === "Public" ? "lock" : "public"}</Sym>{" "}
              {tr(project.visibility === "Public" ? "workspaceMakePrivate" : "workspaceMakePublic")}
            </Btn>
          </div>
          <div className="ws-drop-area">
            <div className="upload-row">
              <label className="button button-primary">
                <Sym>upload_file</Sym> {tr("workspaceUploadFiles")}
                <input className="cache" type="file" multiple onChange={(e: ChangeEvent<HTMLInputElement>) => { void addFiles(project, e.target.files); e.target.value = ""; }} />
              </label>
              <label className="button button-secondary">
                <Sym>drive_folder_upload</Sym> {tr("workspaceUploadFolder")}
                <input className="cache" type="file" multiple {...({ webkitdirectory: "" } as Record<string, string>)} onChange={(e: ChangeEvent<HTMLInputElement>) => { void addFiles(project, e.target.files); e.target.value = ""; }} />
              </label>
              {busy && <span className="muted">{busy}</span>}
            </div>
            <p className="ws-drop-hint">{tr("workspaceCompressionHelp")}</p>
          </div>
        </section>
      )}
      <section className="card ws-files-card">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">{project.name}</p>
            <h2>{tr("workspaceFiles")}</h2>
          </div>
          <span className="count-chip">{project.files.length}</span>
        </div>
        {project.files.length ? (
          <div className="table-wrap ws-table-wrap">
            <table className="data-table ws-files-table">
              <thead>
                <tr>
                  <th>{tr("workspaceFile")}</th>
                  <th>{tr("workspaceSize")}</th>
                  <th>{tr("workspaceStored")}</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {project.files.map((f) => (
                  <tr key={f.id}>
                    <td data-label={tr("workspaceFile")}>
                      <div className="ws-file-cell">
                        <span className="ws-file-ico"><Sym>description</Sym></span>
                        <span className="ws-file-path">{f.path}</span>
                      </div>
                    </td>
                    <td data-label={tr("workspaceSize")}>{sizeLabel(f.size)}</td>
                    <td data-label={tr("workspaceStored")}>
                      <span className="ws-stored-cell">
                        {sizeLabel(f.packedSize)}
                        {f.gz && <Badge tone="ok">{tr("workspaceCompressed")}</Badge>}
                      </span>
                    </td>
                    <td className="row-actions ws-file-actions">
                      <Btn kind="secondary" onClick={() => void fileDownload(f)}><Sym>download</Sym> {tr("workspaceDownload")}</Btn>
                      {owner && <Btn kind="quiet" onClick={() => void removeFile(project, f)}><Sym>delete_outline</Sym> {tr("workspaceRemove")}</Btn>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="folder_open" title={tr("workspaceNoFiles")} text={owner ? tr("workspaceUploadToKeep") : tr("workspaceNoFilesFromOwner")} />
        )}
      </section>
      {owner && (
        <section className="card ws-danger-card">
          <div className="ws-danger-row">
            <div>
              <h2>{tr("workspaceSensitiveZone")}</h2>
              <p className="muted small">
                {language === "fr"
                  ? "La suppression efface définitivement ce dossier et tous ses fichiers."
                  : "Deleting permanently removes this project folder and all of its files."}
              </p>
            </div>
            <div className="record-actions">
              {confirmDelete ? (
                <>
                  <Btn kind="danger" onClick={() => void removeProject(project)}>{tr("workspaceDeleteProject")}</Btn>
                  <Btn kind="quiet" onClick={() => setConfirmDelete(false)}>{language === "fr" ? "Annuler" : "Cancel"}</Btn>
                </>
              ) : (
                <Btn kind="danger" onClick={() => setConfirmDelete(true)}><Sym>delete_outline</Sym> {tr("workspaceDeleteProject")}</Btn>
              )}
            </div>
          </div>
        </section>
      )}
      {help && <Modal title={tr("workspaceAskForHelp")} onClose={() => setHelp(false)}>
        <form className="form-stack" onSubmit={(e) => sendHelp(e, project)}>
          <Field label={tr("workspaceQuestion")}><input name="title" required maxLength={140} defaultValue={tr("workspaceNeedHelpOn").replace("{name}", project.name)} /></Field>
          <Field label={tr("workspaceDetails")}><textarea name="detail" rows={3} maxLength={600} /></Field>
          <AudiencePicker value={audience} onChange={setAudience} myField={account.student?.field ?? ""} />
          <p className="muted small">{tr("workspaceShareForHelp")}</p>
          <div><Btn type="submit">{tr("workspaceSend")}</Btn></div></form></Modal>}
    </>);
  }

  const list = tab === "mine" ? mine : pub;
  return (<>
    <Heading eyebrow={`Student World AI · ${tr("workspaceTitle")}`} title={tr("workspaceTitle")} description={tr("workspaceDescription")} action={<Btn onClick={() => setCreating(true)}>{tr("workspaceNewProject")}</Btn>} />
    <div className="filter-row">
      <button type="button" className={`chip-button ${tab === "mine" ? "on" : ""}`} onClick={() => setTab("mine")}>{tr("workspaceMyProjects")} ({mine.length})</button>
      <button type="button" className={`chip-button ${tab === "public" ? "on" : ""}`} onClick={() => setTab("public")}>{tr("workspacePublicProjects")} ({pub.length})</button>
      <button type="button" className={`chip-button ${tab === "saved" ? "on" : ""}`} onClick={() => setTab("saved")}>Bibliothèque ({savedBooks.length})</button>
    </div>

    {tab === "saved" ? (
      <section className="card">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">Lecture protégée dans ton espace</p>
            <h2>Bibliothèque enregistrée</h2>
          </div>
          <Btn kind="secondary" onClick={() => onNavigate("bibliotheque")}>Explorer la bibliothèque</Btn>
        </div>
        {savedBooks.length ? (
          <div className="record-list">
            {savedBooks.map((item) => (
              <article className="record-card" key={item.id}>
                <span className="record-icon"><Sym>auto_stories</Sym></span>
                <div className="record-details">
                  <h3>{item.title}</h3>
                  <p>{item.author} · {item.depositorName} · {sizeLabel(item.fileSize)}</p>
                  {item.description && <p className="muted small">{item.description}</p>}
                </div>
                <div className="record-actions">
                  <Btn onClick={() => setReadingItem(item)}>Lire</Btn>
                  <Btn kind="quiet" onClick={() => { void removeSavedBook(item); }}>Retirer</Btn>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon="auto_stories"
            title="Aucun document enregistré"
            text="Va dans la Bibliothèque et clique sur « Enregistrer dans mon espace » pour lire tes livres ici, même hors connexion."
            action={<Btn onClick={() => onNavigate("bibliotheque")}>Ouvrir la bibliothèque</Btn>}
          />
        )}
      </section>
    ) : list.length ? (
      <div className="project-grid">
        {list.map((p, i) => (
          <button type="button" key={p.id} className="project-card" style={{ animationDelay: `${i * 50}ms` }} onClick={() => onNavigate("espace-travail", p.id)}>
            <span className="category-icon"><Sym>folder_special</Sym></span><strong>{p.name}</strong><p>{p.description || tr("workspaceNoDescription")}</p>
            <small>{tr("workspaceFileCount").replace("{count}", String(p.files.length))} · {visibilityLabel(p.visibility)}{tab === "public" ? ` · ${p.ownerName}` : ""}</small>
          </button>
        ))}
      </div>
    ) : (
      <section className="card"><Empty icon="folder_special" title={tab === "mine" ? tr("workspaceNoProjects") : tr("workspaceNoPublicProjects")} text={tab === "mine" ? tr("workspaceCreateOrImport") : tr("workspacePublicProjectsEmpty")} action={tab === "mine" ? <Btn onClick={() => setCreating(true)}>{tr("workspaceNewProject")}</Btn> : undefined} /></section>
    )}

    {readingItem && <LibraryReaderModal item={readingItem} account={account} onClose={() => setReadingItem(null)} />}

    {creating && <Modal title={tr("workspaceNewProject")} onClose={() => setCreating(false)}>
      <form className="form-stack" onSubmit={(e) => void create(e)}>
        <Field label={tr("workspaceProjectName")}><input name="name" required maxLength={100} /></Field>
        <Field label={tr("workspaceProjectDescription")}><textarea name="description" rows={3} maxLength={500} /></Field>
        <Field label={tr("workspaceField")}><select name="field" defaultValue={account.student?.field ?? "Autre"}>{FAMILIES.map((field, index) => <option key={field} value={field}>{tr(`authFieldOption${index}`)}</option>)}</select></Field>
        <Field label={tr("workspaceVisibility")}><select name="visibility" defaultValue="Privé"><option value="Privé">{tr("workspacePrivate")}</option><option value="Public">{tr("workspacePublic")}</option></select></Field>
        <div><Btn type="submit">{tr("workspaceCreate")}</Btn></div></form></Modal>}
    <Notice>{tr("workspaceLocalStorageNotice")}</Notice>
  </>);
}

