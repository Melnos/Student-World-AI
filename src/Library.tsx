import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { addLog, makeId, prefsOf } from "./accounts";
import type { Account, Category, LibraryItem } from "./accounts";
import { backendRequest } from "./backendApi";
import { supabase, supabaseBucket } from "./supabaseStorage";
import { getBlob, putBlob, removeBlob, sizeLabel } from "./blobs";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Btn, Empty, Field, Heading, Modal, Notice, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

export const BUILTIN_CATEGORIES: Category[] = [
  { id: "cours", name: "Cours", icon: "menu_book" }, { id: "livres", name: "Livres", icon: "auto_stories" },
  { id: "notes", name: "Notes", icon: "edit_note" }, { id: "resumes", name: "Résumés", icon: "summarize" },
  { id: "fiches", name: "Fiches de révision", icon: "style" }, { id: "exercices", name: "Exercices", icon: "assignment" },
  { id: "examens", name: "Sujets d’examen", icon: "quiz" }, { id: "memoires", name: "Mémoires et thèses", icon: "school" },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ICON_RULES: [RegExp, string][] = [
  [/math|algebre|analyse|statist|probab/, "functions"], [/chimi|labo/, "science"], [/physi|mecani|thermo|electri/, "bolt"],
  [/bio|genet|botani|zoolog|ecolog/, "biotech"], [/sante|medec|anatom|pharma|infirm|clinique/, "medical_services"],
  [/droit|jurid|loi|constitution|justice/, "gavel"], [/econom|financ|compta|bourse|banque|marketing|gestion|commerce/, "payments"],
  [/info|code|program|logiciel|reseau|donnees|web|python|java|algo|cyber/, "code"], [/ia\b|intelligence|machine|robot|automat/, "smart_toy"],
  [/histoire|archeolog|antiqu/, "history_edu"], [/geograph|carte|territoire|environnement|climat/, "public"],
  [/langue|anglais|francais|espagnol|allemand|arabe|traduction|grammaire|linguist/, "translate"], [/litter|poesie|roman|philosoph/, "menu_book"],
  [/art|dessin|peinture|design|photo|cinema|video|audiovis/, "palette"], [/musique|chant|son|audio/, "music_note"],
  [/psycho|sociolog|societe|humain|education|pedagog/, "psychology"], [/architect|batiment|travaux|urbanisme|construction/, "apartment"],
  [/agricult|agrono|elevage|veterin|plante/, "agriculture"], [/transport|logisti|voyage|tourisme|hotel/, "flight"],
  [/examen|sujet|concours|epreuve|quiz|qcm/, "quiz"], [/memoire|these|recherche|article/, "school"], [/resume|synthese/, "summarize"],
  [/fiche|revision/, "style"], [/exercice|tp\b|td\b|travaux pratiques|devoir/, "assignment"], [/livre|ebook|roman|manuel/, "auto_stories"],
  [/note|cahier/, "edit_note"], [/cours|chapitre|lecon/, "menu_book"], [/projet|portfolio/, "rocket_launch"], [/stage|emploi|carriere|cv\b|entretien/, "work"],
];
export function iconForName(name: string): string {
  const n = norm(name);
  for (const [rule, icon] of ICON_RULES) if (rule.test(n)) return icon;
  return "folder";
}

const MAX_FILE = 30 * 1024 * 1024;

const COMPRESSIBLE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const COMPRESS_THRESHOLD = 800 * 1024;
const MAX_IMAGE_DIM = 1600;

async function compressImageIfLarge(file: File): Promise<Blob> {
  if (!COMPRESSIBLE_IMAGE_TYPES.has(file.type) || file.size <= COMPRESS_THRESHOLD) {
    return file;
  }
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("image load failed"));
        el.src = objectUrl;
      });
      const ratio = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);
      const outputType = file.type === "image/png" ? "image/jpeg" : file.type;
      const compressed = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, outputType, 0.82);
      });
      if (compressed && compressed.size > 0 && compressed.size < file.size * 0.92) {
        return compressed;
      }
      return file;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("upload_timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function uploadLibraryFile(documentId: string, file: Blob, fileName: string): Promise<"cloud" | "local"> {
  if (supabase) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const signed = await backendRequest<{ path: string; token: string }>(
        "/api/library/upload-url",
        {
          documentId,
          fileName,
          contentType: file.type || "application/octet-stream",
          fileSize: file.size,
        },
        { signal: controller.signal },
      );
      window.clearTimeout(timer);
      const { error } = await withTimeout(
        supabase.storage.from(supabaseBucket).uploadToSignedUrl(
          signed.path,
          signed.token,
          file,
          { contentType: file.type || "application/octet-stream", upsert: false },
        ),
        25_000,
      );
      if (!error) return "cloud";
    } catch {
      window.clearTimeout(timer);
      // Fallback to IndexedDB storage below when remote storage is slow or unavailable
    }
  }
  await putBlob(`lib:${documentId}`, file);
  return "local";
}

async function fetchLibraryBlob(documentId: string): Promise<Blob | null> {
  if (supabase) {
    try {
      const { url } = await backendRequest<{ url: string }>(`/api/library/${encodeURIComponent(documentId)}/download-url`);
      const res = await fetch(url);
      if (res.ok) return await res.blob();
    } catch {
      // Fall back to local IndexedDB copy below
    }
  }
  return (await getBlob(`savedlib:${documentId}`)) ?? (await getBlob(`lib:${documentId}`)) ?? null;
}

async function deleteLibraryFile(documentId: string): Promise<void> {
  await removeBlob(`lib:${documentId}`).catch(() => undefined);
  await removeBlob(`savedlib:${documentId}`).catch(() => undefined);
  if (supabase) {
    await backendRequest<{ ok: true }>(`/api/library/${encodeURIComponent(documentId)}/delete`, {}).catch(() => undefined);
  }
}

export function LibraryReaderModal({
  item,
  account,
  onClose,
}: {
  item: LibraryItem;
  account: Account;
  onClose: () => void;
}) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewType, setPreviewType] = useState<"pdf" | "image" | "text" | "none">("none");
  const [textContent, setTextContent] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setLoading(true);
    void (async () => {
      const blob = await fetchLibraryBlob(item.id);
      if (!active) return;
      if (!blob) {
        setPreviewType("none");
        setLoading(false);
        return;
      }
      const lower = item.fileName.toLowerCase();
      if (blob.type.includes("pdf") || lower.endsWith(".pdf")) {
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(`${objectUrl}#toolbar=0&navpanes=0`);
        setPreviewType("pdf");
      } else if (blob.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/.test(lower)) {
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setPreviewType("image");
      } else if (blob.type.startsWith("text/") || /\.(txt|md|csv)$/.test(lower)) {
        const txt = await blob.text();
        setTextContent(txt.slice(0, 20000));
        setPreviewType("text");
      } else {
        setPreviewType("none");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, item.fileName]);

  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="reader-shell" onContextMenu={(e) => e.preventDefault()}>
        <div className="reader-meta">
          <span>{item.author}</span>
          <span>·</span>
          <span>{item.subject || "Ressource"}</span>
          <span>·</span>
          <span>{sizeLabel(item.fileSize)}</span>
        </div>
        <div className="reader-frame">
          <div className="reader-watermark" aria-hidden="true">
            Lecture protégée · {account.name} · {account.email}
          </div>
          {loading ? (
            <div className="reader-empty"><div className="spinner" /><p>Ouverture du document dans le lecteur sécurisé…</p></div>
          ) : previewType === "pdf" ? (
            <iframe title={item.title} src={previewUrl} className="reader-iframe" />
          ) : previewType === "image" ? (
            <img src={previewUrl} alt={item.title} className="reader-img" draggable={false} referrerPolicy="no-referrer" onError={() => setPreviewType("none")} />
          ) : previewType === "text" ? (
            <pre className="reader-text">{textContent}</pre>
          ) : (
            <div className="reader-empty">
              <Sym>auto_stories</Sym>
              <strong>Aperçu protégé indisponible hors ligne</strong>
              <p className="muted small">
                {item.description || "Ce document est réservé à la consultation dans Student World AI pour protéger le droit d’auteur."}
              </p>
              <p className="muted small">Fichier : {item.fileName}</p>
            </div>
          )}
        </div>
        <p className="reader-notice">
          <Sym>shield</Sym> Par respect pour le droit d’auteur, ce document se lit directement dans Student World AI (sans téléchargement physique sur l’appareil).
        </p>
      </div>
    </Modal>
  );
}

export default function LibraryHub({ account, shared, update, notify, onNavigate }: SpaceProps) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const [openId, setOpenId] = useState("");
  const [query, setQuery] = useState("");
  const [deposit, setDeposit] = useState(false);
  const [newCat, setNewCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [savingId, setSavingId] = useState("");
  const [readingItem, setReadingItem] = useState<LibraryItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const checkedLegacyIds = useRef<Set<string>>(new Set());

  const prefs = prefsOf(account);
  const savedIds = prefs.savedLibraryIds ?? [];

  const categories = [...BUILTIN_CATEGORIES, ...shared.categories];
  const categoryName = (category: Category) => {
    const index = BUILTIN_CATEGORIES.findIndex((builtin) => builtin.id === category.id);
    return index < 0 ? category.name : tr(`libraryCategory${index}`);
  };
  const current = categories.find((c) => c.id === openId) ?? null;
  const items = shared.library
    .filter((i) => (!current || i.categoryId === current.id) && norm(`${i.title} ${i.author === "Auteur inconnu" ? tr("libraryUnknownAuthor") : i.author} ${i.subject} ${i.depositorName}`).includes(norm(query)))
    .sort((a, b) => b.depositedAt.localeCompare(a.depositedAt));

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const candidates = shared.library.filter(
      (item) => item.depositorId === account.id && !checkedLegacyIds.current.has(item.id),
    );
    if (!candidates.length) return;
    for (const item of candidates) checkedLegacyIds.current.add(item.id);
    void (async () => {
      for (const item of candidates) {
        const legacyFile = await getBlob(`lib:${item.id}`);
        if (!legacyFile) continue;
        await uploadLibraryFile(item.id, legacyFile, item.fileName);
        await removeBlob(`lib:${item.id}`);
        if (active) notify(tr("libraryLegacyTransfer").replace("{file}", item.fileName));
      }
    })().catch((error: unknown) => {
      if (active) notify(error instanceof Error ? error.message : tr("libraryLegacyTransferFailed"));
    });
    return () => { active = false; };
  }, [account.id, shared.library.length]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploading) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const chosenFiles = f.getAll("file").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const folderInput = form.querySelector<HTMLInputElement>('input[name="folder"]');
    const folderFiles = folderInput?.files ? Array.from(folderInput.files).filter((file) => file.size > 0 && !file.name.startsWith(".")) : [];
    const files = chosenFiles.length ? chosenFiles : folderFiles;
    if (!files.length) { notify(tr("libraryChooseFile")); return; }
    const validFiles = files.filter((file) => file.size <= MAX_FILE);
    if (!validFiles.length) { notify(tr("libraryFileTooLarge")); return; }

    const v = (k: string) => String(f.get(k) ?? "").trim();
    const baseTitle = v("title");
    const newItems: LibraryItem[] = [];
    const categoryId = v("category");
    const author = v("author") || "Auteur inconnu";
    const description = v("description");
    const subject = v("subject");
    const year = v("year");
    const langVal = v("language");

    setUploading(true);
    setUploadProgress({ done: 0, total: validFiles.length });
    let completed = 0;
    const BATCH_SIZE = 3;
    try {
      for (let start = 0; start < validFiles.length; start += BATCH_SIZE) {
        const batch = validFiles.slice(start, start + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (file) => {
            const payload = await compressImageIfLarge(file);
            const cleanName = file.name.replace(/\.[^.]+$/, "");
            const itemTitle = validFiles.length === 1
              ? (baseTitle || cleanName)
              : (baseTitle ? `${baseTitle} — ${cleanName}` : cleanName);
            const item: LibraryItem = {
              id: makeId(),
              title: itemTitle.slice(0, 140),
              categoryId,
              author,
              depositorId: account.id,
              depositorName: account.name,
              depositedAt: new Date().toISOString(),
              description,
              subject,
              year,
              language: langVal,
              fileName: file.name,
              fileSize: payload.size,
            };
            await uploadLibraryFile(item.id, payload, file.name);
            completed += 1;
            setUploadProgress({ done: completed, total: validFiles.length });
            return item;
          }),
        );
        newItems.push(...batchResults);
      }
      update((s) => addLog(
        { ...s, library: [...newItems, ...s.library] },
        account.email,
        `Dépôt bibliothèque : ${newItems.length > 1 ? `${newItems.length} documents` : newItems[0]?.title}`,
      ));
      form.reset();
      setDeposit(false);
      notify(
        newItems.length > 1
          ? `${newItems.length} documents déposés dans la bibliothèque.`
          : tr("libraryDocumentDeposited"),
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : tr("libraryUploadFailed"));
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  function createCategory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = catName.trim();
    if (!name || categories.some((c) => norm(categoryName(c)) === norm(name))) { notify(tr("libraryCategoryExists")); return; }
    const category: Category = { id: makeId(), name, icon: iconForName(name), creatorId: account.id };
    update((s) => ({ ...s, categories: [...s.categories, category] }));
    setNewCat(false); setCatName(""); notify(tr("libraryCategoryCreated").replace("{name}", name));
  }

  async function toggleSaveInWorkspace(item: LibraryItem) {
    const already = savedIds.includes(item.id);
    setSavingId(item.id);
    try {
      if (already) {
        await removeBlob(`savedlib:${item.id}`);
        update((s) => ({
          ...s,
          accounts: s.accounts.map((a) =>
            a.id === account.id ? { ...a, prefs: { ...(a.prefs ?? {}), savedLibraryIds: savedIds.filter((id) => id !== item.id) } } : a,
          ),
        }));
        notify("Retiré de Mon espace → Bibliothèque.");
      } else {
        const blob = await fetchLibraryBlob(item.id);
        if (blob) await putBlob(`savedlib:${item.id}`, blob).catch(() => undefined);
        update((s) => ({
          ...s,
          accounts: s.accounts.map((a) =>
            a.id === account.id ? { ...a, prefs: { ...(a.prefs ?? {}), savedLibraryIds: [item.id, ...savedIds] } } : a,
          ),
        }));
        notify("Enregistré dans Mon espace → Bibliothèque (lecture intégrée) !");
      }
    } finally {
      setSavingId("");
    }
  }

  async function remove(i: LibraryItem) {
    try {
      await deleteLibraryFile(i.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : tr("libraryDeleteFailed"));
      return;
    }
    update((s) => ({ ...s, library: s.library.filter((x) => x.id !== i.id) }));
    setConfirmDeleteId("");
  }

  return (<>
    <Heading
      eyebrow={`Student World AI · ${tr("libraryTitle")}`}
      title={current ? categoryName(current) : tr("libraryTitle")}
      description="Consulte et lis les documents directement dans l’application, ou enregistre-les dans Mon espace → Bibliothèque."
      action={
        <div className="heading-actions">
          {current && <Btn kind="quiet" onClick={() => { setOpenId(""); setQuery(""); }}>← {tr("libraryCategories")}</Btn>}
          <Btn kind="secondary" onClick={() => onNavigate("espace-travail")}>Mon espace ({savedIds.length})</Btn>
          <Btn onClick={() => setDeposit(true)}>{tr("libraryDepositDocument")}</Btn>
        </div>
      }
    />

    <Notice>
      Pour protéger le droit d’auteur, aucun fichier tiers n’est téléchargé physiquement sur ton appareil : clique sur « Lire » ou enregistre-le dans Mon espace → Bibliothèque.
    </Notice>

    {!current && (<>
      <div className="category-grid">
        {categories.map((c, i) => (
          <button type="button" key={c.id} className="category-tile" style={{ animationDelay: `${i * 45}ms` }} onClick={() => setOpenId(c.id)}>
            <span className="category-icon"><Sym>{c.icon}</Sym></span>
            <strong>{categoryName(c)}</strong>
            <small>{tr("libraryDocumentCount").replace("{count}", String(shared.library.filter((x) => x.categoryId === c.id).length))}</small>
          </button>
        ))}
        <button type="button" className="category-tile category-new" onClick={() => setNewCat(true)}>
          <span className="category-icon"><Sym>add</Sym></span>
          <strong>{tr("libraryNewCategory")}</strong>
          <small>{tr("libraryIconAdapts")}</small>
        </button>
      </div>
      <section className="card">
        <div className="section-title-row"><div><p className="eyebrow">{tr("libraryRecent")}</p><h2>{tr("libraryLatestDeposits")}</h2></div></div>
        {shared.library.length ? (
          <div className="record-list">
            {[...shared.library].sort((a, b) => b.depositedAt.localeCompare(a.depositedAt)).slice(0, 6).map((i) => {
              const saved = savedIds.includes(i.id);
              return (
                <article className="record-card" key={i.id}>
                  <span className="record-icon"><Sym>{categories.find((c) => c.id === i.categoryId)?.icon ?? "folder"}</Sym></span>
                  <div className="record-details">
                    <h3>{i.title}</h3>
                    <p>{i.depositorName} · {dateLabel(i.depositedAt, language)}</p>
                  </div>
                  <div className="record-actions">
                    <Btn kind="secondary" onClick={() => setReadingItem(i)}>Lire</Btn>
                    <Btn kind="secondary" onClick={() => onNavigate("suivi-etudes", `lib:${i.id}`)}>{language === "fr" ? "Étudier / QCM" : "Study / Quiz"}</Btn>
                    <Btn kind="quiet" disabled={savingId === i.id} onClick={() => { void toggleSaveInWorkspace(i); }}>
                      {saved ? "Dans mon espace" : "Enregistrer"}
                    </Btn>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty icon="auto_stories" title={tr("libraryEmpty")} text={tr("libraryEmptyFirstDocument")} action={<Btn onClick={() => setDeposit(true)}>{tr("libraryDepositDocument")}</Btn>} />
        )}
      </section>
    </>)}

    {current && (<>
      <div className="toolbar"><input type="search" placeholder={tr("librarySearchPlaceholder")} aria-label={tr("librarySearch")} value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      {items.length ? (
        <div className="record-list">
          {items.map((i) => {
            const saved = savedIds.includes(i.id);
            return (
              <article className="record-card" key={i.id}>
                <span className="record-icon"><Sym>{current.icon}</Sym></span>
                <div className="record-details">
                  <h3>{i.title}</h3>
                  <p>{tr("libraryAuthor")}: {i.author === "Auteur inconnu" ? tr("libraryUnknownAuthor") : i.author} · {tr("libraryDepositedBy")} {i.depositorName} {tr("libraryOn")} {dateLabel(i.depositedAt, language)}</p>
                  <p className="muted">{[i.subject, i.year && `${tr("libraryYear")} ${i.year}`, i.language, sizeLabel(i.fileSize)].filter(Boolean).join(" · ")}</p>
                  {i.description && <p>{i.description}</p>}
                </div>
                <div className="record-actions">
                  <Btn onClick={() => setReadingItem(i)}>Lire</Btn>
                  <Btn kind="secondary" onClick={() => onNavigate("suivi-etudes", `lib:${i.id}`)}>{language === "fr" ? "Étudier / QCM" : "Study / Quiz"}</Btn>
                  <Btn kind="secondary" disabled={savingId === i.id} onClick={() => { void toggleSaveInWorkspace(i); }}>
                    {savingId === i.id ? "Enregistrement…" : saved ? "Dans mon espace ✓" : "Enregistrer dans mon espace"}
                  </Btn>
                  {i.depositorId === account.id && (confirmDeleteId === i.id ? (
                    <><Btn kind="danger" onClick={() => { void remove(i); }}>{tr("libraryDelete")}</Btn><Btn kind="quiet" onClick={() => setConfirmDeleteId("")}>{language === "fr" ? "Annuler" : "Cancel"}</Btn></>
                  ) : (
                    <Btn kind="quiet" onClick={() => setConfirmDeleteId(i.id)}>{tr("libraryDelete")}</Btn>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="card"><Empty icon={current.icon} title={tr("libraryNothingHere")} text={tr("libraryBeFirst")} action={<Btn onClick={() => setDeposit(true)}>{tr("libraryDepositDocument")}</Btn>} /></section>
      )}
    </>)}

    {readingItem && <LibraryReaderModal item={readingItem} account={account} onClose={() => setReadingItem(null)} />}

    {deposit && <Modal title={tr("libraryDepositDocument")} onClose={() => setDeposit(false)}>
      <form className="form-stack" onSubmit={submit}>
        <Field label={language === "fr" ? "Titre (auto si vide)" : tr("libraryTitleRequired")}><input name="title" maxLength={140} placeholder={language === "fr" ? "Ex. Cours d’algèbre linéaire" : "e.g. Linear Algebra"} /></Field>
        <Field label={tr("libraryCategoryRequired")}><select name="category" required defaultValue={current?.id ?? ""}><option value="" disabled>{tr("authChoose")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{categoryName(c)}</option>)}</select></Field>
        <Field label={language === "fr" ? "Document(s) (1 ou plusieurs fichiers) *" : tr("libraryFileRequired")}><input name="file" type="file" multiple /></Field>
        <Field label={language === "fr" ? "Ou déposer un dossier complet (facultatif)" : "Or upload an entire folder (optional)"}>
          <input name="folder" type="file" multiple {...({ webkitdirectory: "" } as Record<string, string>)} />
        </Field>
        <Field label={tr("libraryAuthorOptional")}><input name="author" maxLength={120} /></Field>
        <div className="form-grid">
          <Field label={tr("librarySubjectOptional")}><input name="subject" list="lib-subjects" maxLength={120} /><datalist id="lib-subjects">{FAMILIES.map((field, index) => <option key={field} value={tr(`authFieldOption${index}`)} />)}</datalist></Field>
          <Field label={tr("libraryYearOptional")}><input name="year" inputMode="numeric" maxLength={4} /></Field>
        </div>
        <Field label={tr("libraryLanguageOptional")}><input name="language" maxLength={40} /></Field>
        <Field label={tr("libraryDescriptionOptional")}><textarea name="description" rows={3} maxLength={500} /></Field>
        <p className="muted small">{tr("libraryAutoDetails").replace("{name}", account.name)}</p>
        {uploading && uploadProgress && (
          <div className="lib-upload-progress" role="status" aria-live="polite">
            <div className="lib-upload-progress-head">
              <span>{language === "fr" ? `Envoi ${uploadProgress.done} / ${uploadProgress.total}` : `Uploading ${uploadProgress.done} / ${uploadProgress.total}`}</span>
              <span>{Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)}%</span>
            </div>
            <div className="lib-upload-track">
              <span
                className="lib-upload-fill"
                style={{ width: `${Math.max(8, Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100))}%` }}
              />
            </div>
          </div>
        )}
        <div><Btn type="submit" disabled={uploading}>{uploading ? (language === "fr" ? "Envoi rapide…" : "Uploading…") : tr("libraryDeposit")}</Btn></div>
      </form></Modal>}

    {newCat && <Modal title={tr("libraryNewCategory")} onClose={() => setNewCat(false)}>
      <form className="form-stack" onSubmit={createCategory}>
        <Field label={tr("libraryCategoryName")}><input value={catName} onChange={(e) => setCatName(e.target.value)} required maxLength={50} placeholder={tr("libraryCategoryPlaceholder")} autoFocus /></Field>
        <div className="icon-preview"><span className="category-icon"><Sym>{iconForName(catName || "dossier")}</Sym></span><span>{tr("libraryIconPreview")}</span></div>
        <div><Btn type="submit">{tr("libraryCreate")}</Btn></div>
      </form></Modal>}
  </>);
}
