import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { addLog, makeId } from "./accounts";
import type { Category, LibraryItem } from "./accounts";
import { backendRequest } from "./backendApi";
import { supabase, supabaseBucket } from "./supabaseStorage";
import { getBlob, removeBlob, saveBlob, sizeLabel } from "./blobs";
import { FAMILIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Btn, Empty, Field, Heading, Modal, Notice, Sym, dateLabel } from "./ui";

export const BUILTIN_CATEGORIES: Category[] = [
  { id: "cours", name: "Cours", icon: "menu_book" }, { id: "livres", name: "Livres", icon: "auto_stories" },
  { id: "notes", name: "Notes", icon: "edit_note" }, { id: "resumes", name: "Résumés", icon: "summarize" },
  { id: "fiches", name: "Fiches de révision", icon: "style" }, { id: "exercices", name: "Exercices", icon: "assignment" },
  { id: "examens", name: "Sujets d’examen", icon: "quiz" }, { id: "memoires", name: "Mémoires et thèses", icon: "school" },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// L'icône d'une catégorie créée est choisie d'après son nom (mots-clés, accents ignorés).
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

async function uploadLibraryFile(documentId: string, file: Blob, fileName: string): Promise<void> {
  if (!supabase) throw new Error("Supabase Storage n’est pas configuré.");
  const signed = await backendRequest<{ path: string; token: string }>("/api/library/upload-url", {
    documentId,
    fileName,
    contentType: file.type || "application/octet-stream",
    fileSize: file.size,
  });
  const { error } = await supabase.storage.from(supabaseBucket).uploadToSignedUrl(
    signed.path,
    signed.token,
    file,
    { contentType: file.type || "application/octet-stream", upsert: false },
  );
  if (error) throw new Error(`Supabase n’a pas pu enregistrer le fichier : ${error.message}`);
}

async function downloadLibraryFile(documentId: string): Promise<Blob> {
  const { url } = await backendRequest<{ url: string }>(
    `/api/library/${encodeURIComponent(documentId)}/download-url`,
  );
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Le téléchargement Supabase a échoué (HTTP ${response.status}).`);
  return response.blob();
}

async function deleteLibraryFile(documentId: string): Promise<void> {
  await backendRequest<{ ok: true }>(`/api/library/${encodeURIComponent(documentId)}/delete`, {});
}

export default function LibraryHub({ account, shared, update, notify }: SpaceProps) {
  const [openId, setOpenId] = useState("");
  const [query, setQuery] = useState("");
  const [deposit, setDeposit] = useState(false);
  const [newCat, setNewCat] = useState(false);
  const [catName, setCatName] = useState("");
  const categories = [...BUILTIN_CATEGORIES, ...shared.categories];
  const current = categories.find((c) => c.id === openId) ?? null;
  const items = shared.library.filter((i) => (!current || i.categoryId === current.id) && norm(`${i.title} ${i.author} ${i.subject} ${i.depositorName}`).includes(norm(query)))
    .sort((a, b) => b.depositedAt.localeCompare(a.depositedAt));

  useEffect(() => {
    let active = true;
    void (async () => {
      for (const item of shared.library) {
        if (item.depositorId !== account.id) continue;
        const legacyFile = await getBlob(`lib:${item.id}`);
        if (!legacyFile) continue;
        await uploadLibraryFile(item.id, legacyFile, item.fileName);
        await removeBlob(`lib:${item.id}`);
        if (active) notify(`Le fichier « ${item.fileName} » a été transféré vers le stockage partagé.`);
      }
    })().catch((error: unknown) => {
      if (active) notify(error instanceof Error ? error.message : "Le transfert d’un ancien document a échoué.");
    });
    return () => { active = false; };
  }, [account.id, shared.library]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    const file = f.get("file");
    if (!(file instanceof File) || file.size === 0) { notify("Choisis un fichier à déposer."); return; }
    if (file.size > MAX_FILE) { notify("Le fichier dépasse 30 Mo."); return; }
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const item: LibraryItem = {
      id: makeId(), title: v("title"), categoryId: v("category"), author: v("author") || "Auteur inconnu", depositorId: account.id, depositorName: account.name,
      depositedAt: new Date().toISOString(), description: v("description"), subject: v("subject"), year: v("year"), language: v("language"), fileName: file.name, fileSize: file.size,
    };
    try { await uploadLibraryFile(item.id, file, file.name); } catch (error) {
      notify(error instanceof Error ? error.message : "Supabase Storage n’a pas pu enregistrer le fichier.");
      return;
    }
    update((s) => addLog({ ...s, library: [item, ...s.library] }, account.email, `Dépôt bibliothèque : ${item.title}`));
    setDeposit(false); notify("Document déposé. Merci !");
  }
  function createCategory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = catName.trim();
    if (!name || categories.some((c) => norm(c.name) === norm(name))) { notify("Cette catégorie existe déjà."); return; }
    const category: Category = { id: makeId(), name, icon: iconForName(name), creatorId: account.id };
    update((s) => ({ ...s, categories: [...s.categories, category] }));
    setNewCat(false); setCatName(""); notify(`Catégorie « ${name} » créée.`);
  }
  async function download(i: LibraryItem) {
    try {
      const blob = await downloadLibraryFile(i.id);
      saveBlob(i.fileName, blob);
    } catch (error) {
      const localFile = await getBlob(`lib:${i.id}`);
      if (localFile) saveBlob(i.fileName, localFile);
      else notify(error instanceof Error ? error.message : "Le téléchargement a échoué.");
    }
  }
  async function remove(i: LibraryItem) {
    if (!window.confirm(`Supprimer « ${i.title} » ?`)) return;
    try {
      await deleteLibraryFile(i.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Le fichier n’a pas pu être supprimé.");
      return;
    }
    update((s) => ({ ...s, library: s.library.filter((x) => x.id !== i.id) }));
  }

  return (<>
    <Heading eyebrow="Student World AI · Bibliothèque" title={current ? current.name : "Bibliothèque"} description={current ? "Tout ce que les étudiants ont déposé dans cette catégorie." : "Les cours, livres et ressources déposés par toute la communauté."}
      action={<div className="heading-actions">{current && <Btn kind="quiet" onClick={() => { setOpenId(""); setQuery(""); }}>← Catégories</Btn>}<Btn onClick={() => setDeposit(true)}>Déposer un document</Btn></div>} />
    <Notice>Les documents déposés sont stockés dans Supabase Storage et accessibles aux comptes connectés.</Notice>
    {!current && (<>
      <div className="category-grid">
        {categories.map((c, i) => (
          <button type="button" key={c.id} className="category-tile" style={{ animationDelay: `${i * 45}ms` }} onClick={() => setOpenId(c.id)}>
            <span className="category-icon"><Sym>{c.icon}</Sym></span><strong>{c.name}</strong><small>{shared.library.filter((x) => x.categoryId === c.id).length} document(s)</small>
          </button>
        ))}
        <button type="button" className="category-tile category-new" onClick={() => setNewCat(true)}><span className="category-icon"><Sym>add</Sym></span><strong>Nouvelle catégorie</strong><small>L’icône s’adapte au nom</small></button>
      </div>
      <section className="card"><div className="section-title-row"><div><p className="eyebrow">Récents</p><h2>Derniers dépôts</h2></div></div>
        {shared.library.length ? <div className="record-list">{shared.library.slice(0, 5).map((i) => <article className="record-card" key={i.id}><span className="record-icon"><Sym>{categories.find((c) => c.id === i.categoryId)?.icon ?? "folder"}</Sym></span><div className="record-details"><h3>{i.title}</h3><p>{i.depositorName} · {dateLabel(i.depositedAt)}</p></div></article>)}</div>
          : <Empty icon="auto_stories" title="La bibliothèque est vide" text="Dépose le premier document pour la lancer." action={<Btn onClick={() => setDeposit(true)}>Déposer un document</Btn>} />}
      </section>
    </>)}
    {current && (<>
      <div className="toolbar"><input type="search" placeholder="Rechercher un titre, un auteur, une matière" aria-label="Rechercher" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      {items.length ? <div className="record-list">{items.map((i) => (
        <article className="record-card" key={i.id}>
          <span className="record-icon"><Sym>{current.icon}</Sym></span>
          <div className="record-details"><h3>{i.title}</h3>
            <p>Auteur : {i.author} · Déposé par {i.depositorName} le {dateLabel(i.depositedAt)}</p>
            <p className="muted">{[i.subject, i.year && `Année ${i.year}`, i.language, sizeLabel(i.fileSize)].filter(Boolean).join(" · ")}</p>
            {i.description && <p>{i.description}</p>}</div>
          <div className="record-actions">
            <Btn kind="secondary" onClick={() => { void download(i); }}>Télécharger</Btn>
            {i.depositorId === account.id && <Btn kind="quiet" onClick={() => remove(i)}>Supprimer</Btn>}
          </div>
        </article>))}</div> : <section className="card"><Empty icon={current.icon} title="Rien ici pour l’instant" text="Sois le premier à déposer un document dans cette catégorie." action={<Btn onClick={() => setDeposit(true)}>Déposer un document</Btn>} /></section>}
    </>)}
    {deposit && <Modal title="Déposer un document" onClose={() => setDeposit(false)}>
      <form className="form-stack" onSubmit={submit}>
        <Field label="Titre (obligatoire)"><input name="title" required maxLength={140} /></Field>
        <Field label="Catégorie (obligatoire)"><select name="category" required defaultValue={current?.id ?? ""}><option value="" disabled>Choisir</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Fichier (obligatoire, 30 Mo maximum)"><input name="file" type="file" required /></Field>
        <Field label="Auteur (facultatif : « Auteur inconnu » par défaut)"><input name="author" maxLength={120} /></Field>
        <div className="form-grid">
          <Field label="Matière ou domaine (facultatif)"><input name="subject" list="lib-subjects" maxLength={120} /><datalist id="lib-subjects">{FAMILIES.map((f) => <option key={f} value={f} />)}</datalist></Field>
          <Field label="Année (facultatif)"><input name="year" inputMode="numeric" maxLength={4} /></Field>
        </div>
        <Field label="Langue (facultatif)"><input name="language" maxLength={40} /></Field>
        <Field label="Description (facultatif)"><textarea name="description" rows={3} maxLength={500} /></Field>
        <p className="muted small">Ajoutés automatiquement : ton nom ({account.name}) et la date de dépôt.</p>
        <div><Btn type="submit">Déposer</Btn></div>
      </form></Modal>}
    {newCat && <Modal title="Nouvelle catégorie" onClose={() => setNewCat(false)}>
      <form className="form-stack" onSubmit={createCategory}>
        <Field label="Nom de la catégorie"><input value={catName} onChange={(e) => setCatName(e.target.value)} required maxLength={50} placeholder="Ex. Chimie organique, Droit des affaires…" autoFocus /></Field>
        <div className="icon-preview"><span className="category-icon"><Sym>{iconForName(catName || "dossier")}</Sym></span><span>Icône choisie d’après le nom</span></div>
        <div><Btn type="submit">Créer</Btn></div>
      </form></Modal>}
  </>);
}
