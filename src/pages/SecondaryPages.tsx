import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { FAMILIES as fields } from "../families";
import type {
  AppData,
  AppPreferences,
  OrganizationProfile,
  PageId,
  StudentProfile,
  StudyGroup,
  VerifiedOpportunity,
} from "../types";
import { Sym, safeHttpUrl } from "../ui";

type UpdateData = (update: (current: AppData) => AppData) => void;
type Notify = (message: string) => void;

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function dateLabel(value: string): string {
  if (!value) return "Date à préciser";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Date invalide";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function Symbol({ children }: { children: string }) {
  return <Sym>{children}</Sym>;
}

function Heading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">Student World AI · Espace étudiant</p><h1>{title}</h1><p className="page-description">{description}</p></div>{action}</div>;
}

function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Symbol>{icon}</Symbol></span><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function Notice({ children, kind = "info" }: { children: ReactNode; kind?: "info" | "warning" }) {
  return <div className={`notice notice-${kind}`}><Symbol>{kind === "info" ? "info" : "warning"}</Symbol><span>{children}</span></div>;
}

export function OpportunityDetailPage({
  opportunity,
  onBack,
  onApply,
}: {
  opportunity: VerifiedOpportunity | null;
  onBack: () => void;
  onApply: (opportunity: VerifiedOpportunity) => void;
}) {
  if (!opportunity) {
    return <>
      <Heading title="Détail d’une offre" description="Consulte les critères avant de préparer ton dossier." />
      <section className="card"><Empty icon="work_outline" title="Aucune offre sélectionnée" text="Ouvre une offre vérifiée depuis la page Opportunités pour consulter son détail." action={<button className="button button-secondary" type="button" onClick={onBack}>Retour aux opportunités</button>} /></section>
    </>;
  }

  return <>
    <Heading title="Détail d’une offre" description="Vérifie les conditions et le lien de l’organisateur avant de candidater." action={<button className="button button-secondary" type="button" onClick={onBack}>← Retour aux opportunités</button>} />
    <article className="card offer-detail-card">
      <span className="offer-verified"><Symbol>verified</Symbol> Source vérifiée</span>
      <p className="eyebrow">{opportunity.country} · {opportunity.field}</p>
      <h2>{opportunity.title}</h2>
      <p className="offer-organizer">{opportunity.organizer}</p>
      <div className="offer-facts"><div><small>Date limite</small><strong>{dateLabel(opportunity.deadline)}</strong></div><div><small>Organisateur</small><strong>{opportunity.organizer}</strong></div><div><small>Ajoutée au répertoire</small><strong>{dateLabel(opportunity.verifiedAt)}</strong></div></div>
      {opportunity.notes && <div className="offer-description"><h3>Conditions et remarques</h3><p>{opportunity.notes}</p></div>}
      <div className="offer-actions">{safeHttpUrl(opportunity.officialUrl) && <a className="button button-secondary" href={safeHttpUrl(opportunity.officialUrl)} target="_blank" rel="noreferrer">Consulter la source officielle ↗</a>}<button className="button button-primary" type="button" onClick={() => onApply(opportunity)}>Suivre cette candidature</button></div>
    </article>
  </>;
}

export function LibraryPage({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: Notify }) {
  const [folder, setFolder] = useState("Cours");
  const folders = ["Cours", "Livres", "Résumés", "Fiches", "Exercices", "Notes"];
  const documents = data.documents.filter((document) => document.folder === folder);

  function addFiles(event: FormEvent<HTMLInputElement>) {
    const files = event.currentTarget.files;
    if (!files?.length) return;
    const added = Array.from(files).map((file) => ({ id: createId(), name: file.name, size: file.size, folder, addedAt: new Date().toISOString() }));
    updateData((current) => ({ ...current, documents: [...added, ...current.documents] }));
    notify(`${added.length} document${added.length === 1 ? "" : "s"} ajouté${added.length === 1 ? "" : "s"} à ${folder}.`);
    event.currentTarget.value = "";
  }

  function removeDocument(id: string) {
    updateData((current) => ({ ...current, documents: current.documents.filter((document) => document.id !== id) }));
    notify("Document retiré de la liste locale.");
  }

  return <>
    <Heading title="Bibliothèque" description="Importe et classe tes supports d’étude dans des dossiers faciles à retrouver." action={<label className="button button-primary file-picker">＋ Importer un fichier<input type="file" multiple onChange={addFiles} /></label>} />
    <div className="notice notice-info"><Symbol>info</Symbol><span>Les noms et tailles sont gardés sur cet appareil. Les fichiers ne sont pas envoyés vers un serveur.</span></div>
    <section className="folder-grid" aria-label="Dossiers de la bibliothèque">{folders.map((name, index) => <button className={`folder-card ${folder === name ? "folder-active" : ""}`} type="button" key={name} onClick={() => setFolder(name)}><span className="folder-icon"><Symbol>{["folder", "menu_book", "summarize", "style", "assignment", "notes"][index] ?? "folder"}</Symbol></span><strong>{name}</strong><small>{data.documents.filter((document) => document.folder === name).length} fichiers</small></button>)}</section>
    <section className="card">
      <div className="section-title-row"><div><p className="eyebrow">Mes ressources</p><h2>{folder}</h2></div><span className="count-chip">{documents.length} document{documents.length === 1 ? "" : "s"}</span></div>
      {documents.length ? <div className="record-list">{documents.map((document) => <article className="record-card" key={document.id}><span className="record-icon"><Symbol>description</Symbol></span><div className="record-details"><h3>{document.name}</h3><small>{document.size < 1024 * 1024 ? `${Math.max(1, Math.round(document.size / 1024))} Ko` : `${(document.size / (1024 * 1024)).toFixed(1)} Mo`} · ajouté le {dateLabel(document.addedAt.slice(0, 10))}</small></div><button className="icon-button danger-icon" type="button" aria-label={`Retirer ${document.name}`} onClick={() => removeDocument(document.id)}>×</button></article>)}</div> : <Empty icon="folder_open" title="Ce dossier est encore vide" text="Ajoute un document depuis ton appareil pour commencer à organiser tes ressources." action={<label className="button button-secondary file-picker">Choisir un fichier<input type="file" multiple onChange={addFiles} /></label>} />}
    </section>
  </>;
}

export function WorkspacePage({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: Notify }) {
  const [draft, setDraft] = useState(data.workspaceNotes);
  const [saved, setSaved] = useState(true);

  function updateDraft(value: string) {
    setDraft(value);
    setSaved(false);
  }

  function saveNotes() {
    updateData((current) => ({ ...current, workspaceNotes: draft }));
    setSaved(true);
    notify("Tes notes sont enregistrées sur cet appareil.");
  }

  function downloadNotes() {
    const file = new Blob([draft], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mes-notes-student-world-ai.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <Heading title="Espace de travail" description="Un espace simple pour prendre des notes et préparer tes prochaines étapes." action={<button className="button button-secondary" type="button" onClick={downloadNotes} disabled={!draft.trim()}>Télécharger mes notes</button>} />
    <div className="workspace-layout">
      <section className="card workspace-editor">
        <div className="section-title-row"><div><p className="eyebrow">Bloc-notes</p><h2>Mon espace de travail</h2></div><span className={`save-state ${saved ? "save-ok" : ""}`}>{saved ? "Enregistré" : "Modifications en attente"}</span></div>
        <label className="sr-only" htmlFor="workspace-notes">Notes personnelles</label><textarea id="workspace-notes" className="workspace-textarea" value={draft} onChange={(event) => updateDraft(event.target.value)} placeholder="Note ici tes idées, les pièces à réunir ou ton plan de révision…" maxLength={10000} />
        <div className="workspace-footer"><small>{draft.length} caractères · privé sur cet appareil</small><button className="button button-primary" type="button" onClick={saveNotes}>Enregistrer les notes</button></div>
      </section>
      <aside className="card workspace-sidebar"><p className="eyebrow">Méthode</p><h2>Un pas après l’autre.</h2><ol><li>Note ce que tu dois faire.</li><li>Ajoute les dates importantes au calendrier.</li><li>Demande de l’aide si tu bloques.</li></ol><p>Les documents de ta bibliothèque restent accessibles dans leur dossier.</p></aside>
    </div>
  </>;
}

export function InterviewPage() {
  const [question, setQuestion] = useState("Présente-toi en quelques phrases.");
  const [answer, setAnswer] = useState("");
  const [done, setDone] = useState(false);
  const questions = ["Présente-toi en quelques phrases.", "Pourquoi cette formation ou cette opportunité t’intéresse-t-elle ?", "Raconte une difficulté que tu as surmontée.", "Qu’aimerais-tu apprendre pendant cette expérience ?"];

  return <>
    <Heading title="Simulateur d’entretien IA" description="Entraîne-toi à répondre aux questions fréquentes et prépare tes idées." />
    <div className="notice notice-warning"><Symbol>info</Symbol><span>Le service IA n’est pas encore connecté. Cet entraînement est manuel : aucune réponse n’est générée ni envoyée.</span></div>
    <section className="card interview-card">
      <div className="interview-intro"><span className="interview-icon"><Symbol>record_voice_over</Symbol></span><div><p className="eyebrow">Entraînement personnel</p><h2>Prépare ta prochaine conversation.</h2><p>Choisis une question, formule ta réponse, puis relis-la à voix haute.</p></div></div>
      <div className="interview-question"><small>QUESTION</small><strong>{question}</strong><div className="question-picks">{questions.map((item, index) => <button type="button" key={item} className={question === item ? "question-active" : ""} onClick={() => { setQuestion(item); setDone(false); }}>{`Question ${index + 1}`}</button>)}</div></div>
      <Field label="Ma réponse"><textarea value={answer} onChange={(event) => { setAnswer(event.target.value); setDone(false); }} rows={6} maxLength={1800} placeholder="Structure ta réponse : situation, action, résultat, apprentissage…" /></Field>
      <div className="form-actions"><button type="button" className="button button-primary" disabled={!answer.trim()} onClick={() => setDone(true)}>Terminer ma réponse</button></div>
      {done && <div className="notice notice-info interview-feedback"><Symbol>task_alt</Symbol><span>Réponse préparée. Pense à donner un exemple concret et à conclure par ce que tu as appris.</span></div>}
    </section>
  </>;
}

export function StudyGroupsPage({ data, updateData, profile, notify }: { data: AppData; updateData: UpdateData; profile: StudentProfile; notify: Notify }) {
  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const group: StudyGroup = { id: createId(), name: String(form.get("name") ?? "").trim(), field: String(form.get("field") ?? profile.field), schedule: String(form.get("schedule") ?? "").trim(), description: String(form.get("description") ?? "").trim(), members: 1, joined: true };
    updateData((current) => ({ ...current, studyGroups: [group, ...current.studyGroups] }));
    event.currentTarget.reset();
    notify("Groupe d’étude créé dans cette version locale.");
  }

  function toggleGroup(id: string) {
    updateData((current) => ({ ...current, studyGroups: current.studyGroups.map((group) => group.id === id ? { ...group, joined: !group.joined, members: Math.max(1, group.members + (group.joined ? -1 : 1)) } : group) }));
  }

  return <>
    <Heading title="Groupes d’étude" description="Organise des séances et retrouve des étudiants autour des mêmes matières." />
    <div className="notice notice-info"><Symbol>groups</Symbol><span>Les groupes créés ici restent sur cet appareil. Le partage entre étudiants sera activé avec le service en ligne.</span></div>
    <div className="groups-layout">
      <section className="card"><div className="section-title-row"><div><p className="eyebrow">Communauté de révision</p><h2>Groupes disponibles</h2></div><span className="count-chip">{data.studyGroups.length}</span></div>
        {data.studyGroups.length ? <div className="group-grid">{data.studyGroups.map((group) => <article className="group-card" key={group.id}><span className="group-icon"><Symbol>groups</Symbol></span><p className="eyebrow">{group.field}</p><h3>{group.name}</h3><p>{group.description}</p><small>{group.schedule || "Horaire à définir"} · {group.members} membre{group.members === 1 ? "" : "s"}</small><button type="button" className={`button ${group.joined ? "button-secondary" : "button-primary"}`} onClick={() => toggleGroup(group.id)}>{group.joined ? "Quitter le groupe" : "Rejoindre le groupe"}</button></article>)}</div> : <Empty icon="groups" title="Aucun groupe pour le moment" text="Crée le premier groupe et indique la matière ainsi que le moment de révision." />}
      </section>
      <section className="card group-create"><p className="eyebrow">À toi de jouer</p><h2>Créer un groupe</h2><form className="form-stack" onSubmit={createGroup}><Field label="Nom du groupe"><input name="name" required maxLength={80} placeholder="Ex. Révisions d’anatomie" /></Field><Field label="Domaine"><select name="field" defaultValue={profile.field}>{fields.map((field) => <option key={field}>{field}</option>)}</select></Field><Field label="Horaire proposé"><input name="schedule" placeholder="Ex. Mardi après-midi" maxLength={80} /></Field><Field label="Description"><textarea name="description" rows={3} maxLength={400} placeholder="Matières, objectifs, niveau…" /></Field><button className="button button-primary" type="submit">Créer mon groupe</button></form></section>
    </div>
  </>;
}

export function ProgressPage({ data, profile }: { data: AppData; profile: StudentProfile }) {
  const sent = data.applications.filter((application) => application.status === "Envoyée" || application.status === "Acceptée").length;
  const completed = data.applications.filter((application) => application.status === "Acceptée").length;
  const steps = [
    { title: "Créer ton profil étudiant", done: Boolean(profile.name && profile.email && profile.university) },
    { title: "Ajouter une candidature à ton suivi", done: data.applications.length > 0 },
    { title: "Consulter une offre vérifiée", done: data.verifiedOpportunities.length > 0 },
    { title: "Participer à l’entraide étudiante", done: data.aidRequests.length > 0 },
  ];

  return <>
    <Heading title="Ma progression" description="Retrouve les étapes déjà franchies dans ton parcours étudiant." />
    <section className="progress-summary"><div><small>Dossiers envoyés ou acceptés</small><strong>{sent}</strong></div><div><small>Candidatures acceptées</small><strong>{completed}</strong></div><div><small>Étapes complétées</small><strong>{steps.filter((step) => step.done).length}/{steps.length}</strong></div></section>
    <section className="card"><div className="section-title-row"><div><p className="eyebrow">Ton parcours</p><h2>Étape après étape</h2></div></div><div className="progress-steps">{steps.map((step, index) => <div className={`progress-step ${step.done ? "step-done" : ""}`} key={step.title}><span>{step.done ? <Symbol>check</Symbol> : `0${index + 1}`}</span><div><strong>{step.title}</strong><small>{step.done ? "Terminé" : "À découvrir"}</small></div></div>)}</div><p className="progress-note">Les points et badges ne sont pas activés dans cette version. Ta progression reflète uniquement tes actions enregistrées.</p></section>
  </>;
}

type NoticeItem = { id: string; title: string; details: string; date: string; target: PageId };

export function NotificationsPage({ data, updateData, onNavigate }: { data: AppData; updateData: UpdateData; onNavigate: (page: PageId) => void }) {
  const notifications: NoticeItem[] = [
    ...data.applications.filter((item) => item.deadline).map((item) => ({ id: `candidature-${item.id}`, title: `Échéance : ${item.title}`, details: `Date limite le ${dateLabel(item.deadline)}.`, date: item.deadline, target: "suivi-candidatures" as const })),
    ...data.contests.map((item) => ({ id: `concours-${item.id}`, title: `Concours : ${item.title}`, details: `À noter pour le ${dateLabel(item.date)}.`, date: item.date, target: "concours" as const })),
    ...data.opportunityProposals.map((item) => ({ id: `offre-${item.id}`, title: `Proposition à vérifier : ${item.title}`, details: "Cette offre n’est pas encore publiée comme vérifiée.", date: item.submittedAt, target: "opportunites" as const })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const unread = notifications.filter((item) => !data.readNotificationIds.includes(item.id)).length;

  function markAllRead() {
    updateData((current) => ({ ...current, readNotificationIds: notifications.map((item) => item.id) }));
  }

  return <>
    <Heading title="Notifications" description="Les dates importantes et les nouveautés de ton espace." action={<button className="button button-secondary" type="button" onClick={markAllRead} disabled={!unread}>Tout marquer comme lu</button>} />
    <section className="card"><div className="section-title-row"><div><p className="eyebrow">Ton activité</p><h2>{unread} notification{unread === 1 ? "" : "s"} non lue{unread === 1 ? "" : "s"}</h2></div></div>
      {notifications.length ? <div className="notification-list">{notifications.map((item) => <button className={`notification-row ${data.readNotificationIds.includes(item.id) ? "notification-read" : ""}`} type="button" key={item.id} onClick={() => { updateData((current) => ({ ...current, readNotificationIds: [...new Set([...current.readNotificationIds, item.id])] })); onNavigate(item.target); }}><span className="notification-dot" /><span><strong>{item.title}</strong><small>{item.details}</small></span><time>{dateLabel(item.date)}</time></button>)}</div> : <Empty icon="notifications" title="Tout est calme" text="Tes échéances et les nouveautés apparaîtront ici." />}
    </section>
  </>;
}

export function SettingsPage({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: Notify }) {
  function changePreference(key: keyof AppPreferences, checked: boolean) {
    updateData((current) => ({ ...current, preferences: { ...current.preferences, [key]: checked } }));
    notify("Préférence enregistrée sur cet appareil.");
  }
  const preferences: { key: keyof AppPreferences; title: string; description: string }[] = [
    { key: "deadlineReminders", title: "Rappels d’échéances", description: "Afficher les dates de tes candidatures dans ton tableau de bord." },
    { key: "emailNotifications", title: "Notifications par courriel", description: "Préférence enregistrée, en attente d’un service de messagerie." },
    { key: "lowDataMode", title: "Connexion limitée", description: "Préférer une interface légère et limiter les contenus non essentiels." },
    { key: "darkMode", title: "Apparence sombre", description: "Activer une palette à faible luminosité pour tes pages." },
  ];

  return <>
    <Heading title="Paramètres" description="Choisis comment tu souhaites utiliser Student World AI." />
    <section className="card settings-card"><p className="eyebrow">Préférences</p><h2>Ton expérience</h2>{preferences.map((item) => <label className="setting-row" key={item.key}><span><strong>{item.title}</strong><small>{item.description}</small></span><input type="checkbox" checked={data.preferences[item.key]} onChange={(event) => changePreference(item.key, event.target.checked)} /></label>)}</section>
    <section className="card"><p className="eyebrow">Compte</p><h2>Stockage local</h2><p className="muted">Les informations de cette version restent dans ce navigateur. La synchronisation entre appareils sera disponible après la mise en place du backend.</p></section>
  </>;
}

export function OrganizationPage({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: Notify }) {
  function saveOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const profile: OrganizationProfile = { name: String(form.get("name") ?? "").trim(), type: String(form.get("type") ?? ""), country: String(form.get("country") ?? "").trim(), email: String(form.get("email") ?? "").trim(), description: String(form.get("description") ?? "").trim() };
    updateData((current) => ({ ...current, organizationProfile: profile }));
    notify("Présentation de l’organisation enregistrée localement.");
  }

  return <>
    <Heading title="Espace organisation" description="Présente ton organisation et prépare des opportunités destinées aux étudiants." />
    <Notice>Les offres soumises depuis cette interface ne sont pas publiées automatiquement. Une vérification humaine et un service de compte organisation sont requis.</Notice>
    <section className="card organization-form-card"><p className="eyebrow">Présentation</p><h2>Profil de l’organisation</h2><form className="form-stack" onSubmit={saveOrganization}><Field label="Nom de l’organisation"><input name="name" defaultValue={data.organizationProfile?.name ?? ""} required maxLength={120} /></Field><div className="form-grid"><Field label="Type d’organisation"><select name="type" defaultValue={data.organizationProfile?.type ?? "Université"}>{["Université", "Association", "Entreprise", "Institution publique", "Autre"].map((item) => <option key={item}>{item}</option>)}</select></Field><Field label="Pays"><input name="country" defaultValue={data.organizationProfile?.country ?? ""} required /></Field></div><Field label="Adresse courriel de contact"><input name="email" type="email" defaultValue={data.organizationProfile?.email ?? ""} required /></Field><Field label="Présentation"><textarea name="description" rows={4} maxLength={700} defaultValue={data.organizationProfile?.description ?? ""} placeholder="Présente brièvement ta mission et les publics concernés." /></Field><div><button className="button button-primary" type="submit">Enregistrer le profil</button></div></form></section>
    <section className="card organization-next"><span className="feature-icon"><Symbol>campaign</Symbol></span><div><p className="eyebrow">Prochaine étape</p><h2>Publier une opportunité</h2><p>Prépare l’offre avec ses critères, sa date limite et son lien officiel.</p></div><button className="button button-secondary" type="button" onClick={() => notify("Le dépôt et la vérification d’offres seront reliés au service organisation.")}>Préparer une offre</button></section>
  </>;
}

export function ReceivedApplicationsPage() {
  return <>
    <Heading title="Candidatures reçues" description="Les dossiers adressés à ton organisation seront regroupés ici." />
    <Notice kind="warning">Aucun service organisation en ligne n’est connecté. Aucun dossier réel n’est actuellement reçu ou affiché.</Notice>
    <section className="card"><Empty icon="move_to_inbox" title="Aucune candidature reçue" text="Quand le portail organisation sera relié à la base de données, les candidatures apparaîtront ici avec leur statut." /></section>
  </>;
}

export function AdministrationPage({ data, updateData, notify }: { data: AppData; updateData: UpdateData; notify: Notify }) {
  function verifyProposal(id: string) {
    const proposal = data.opportunityProposals.find((item) => item.id === id);
    if (!proposal) return;
    const verified: VerifiedOpportunity = { ...proposal, verifiedAt: new Date().toISOString().slice(0, 10) };
    updateData((current) => ({ ...current, opportunityProposals: current.opportunityProposals.filter((item) => item.id !== id), verifiedOpportunities: [verified, ...current.verifiedOpportunities] }));
    notify("Offre déplacée vers le répertoire vérifié. Confirme les informations depuis la source officielle.");
  }

  return <>
    <Heading title="Administration" description="Vérifie les propositions et garde le répertoire fiable." />
    <Notice kind="warning">Interface de démonstration locale : elle ne protège pas les rôles. N’y traite pas de données réelles tant que l’authentification administrateur n’est pas configurée.</Notice>
    <section className="card"><div className="section-title-row"><div><p className="eyebrow">Modération</p><h2>Offres à vérifier</h2></div><span className="count-chip">{data.opportunityProposals.length} en attente</span></div>
      {data.opportunityProposals.length ? <div className="record-list">{data.opportunityProposals.map((item) => <article className="record-card" key={item.id}><div className="record-details"><h3>{item.title}</h3><p>{item.organizer} · {item.country} · {item.field}</p><small>Échéance : {dateLabel(item.deadline)}{safeHttpUrl(item.officialUrl) && <> · <a href={safeHttpUrl(item.officialUrl)} target="_blank" rel="noreferrer">Ouvrir la source ↗</a></>}</small>{item.notes && <small>{item.notes}</small>}</div><button className="button button-secondary" type="button" onClick={() => verifyProposal(item.id)}>Marquer comme vérifiée</button></article>)}</div> : <Empty icon="verified" title="Aucune proposition à modérer" text="Les offres proposées par les étudiants apparaîtront ici. Vérifie toujours leur source avant publication." />}
    </section>
  </>;
}

