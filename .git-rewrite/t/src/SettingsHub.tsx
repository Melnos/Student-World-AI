import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { addLog, prefsOf } from "./accounts";
import type { Account, Prefs } from "./accounts";
import { FAMILIES, SPECIALTIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Avatar, Btn, Field, Heading, Sym } from "./ui";
import { useTheme } from "./ThemeContext";
import { useLanguage } from "./LanguageContext";

type Section = "compte" | "langue" | "notifications" | "apparence" | "securite" | "donnees" | "apropos";
const SECTIONS: { id: Section; label: string; icon: string; hint: string }[] = [
  { id: "compte", label: "Profil", icon: "person", hint: "Photo et infos" },
  { id: "langue", label: "Langue", icon: "translate", hint: "Langue du site" },
  { id: "notifications", label: "Notifications", icon: "notifications", hint: "Préférences de notification" },
  { id: "apparence", label: "Apparence", icon: "palette", hint: "Thème et affichage" },
  { id: "securite", label: "Sécurité", icon: "lock", hint: "Sécurité du compte" },
  { id: "donnees", label: "Données", icon: "folder", hint: "Gestion des données" },
  { id: "apropos", label: "À propos", icon: "info", hint: "À propos de l'application" },
];

function resizeToDataUrl(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      canvas.getContext("2d")?.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}

export default function SettingsHub({ account, update, notify, onProfileSaved }: SpaceProps & { onProfileSaved?: (name: string, university: string, field: string, specialty: string) => void }) {
  const [section, setSection] = useState<Section>("compte");
  const [drag, setDrag] = useState(false);
  const [family, setFamily] = useState(account.student?.field ?? "");
  const fileRef = useRef<HTMLInputElement>(null);
  const prefs = prefsOf(account);
  const { theme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();

  const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, prefs: { ...(a.prefs ?? {}), [key]: value } } : a)) }));
    if (key === "theme") {
      setTheme(value === "sombre" ? "dark" : "light");
    }
    if (key === "uiLang") {
      setLanguage(value as "en" | "fr");
    }
  };
  const patch = (changes: Partial<Account>) => update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, ...changes } : a)) }));

  async function takePhoto(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) { notify("Choisis une image."); return; }
    try { patch({ photo: await resizeToDataUrl(file) }); notify("Photo de profil mise à jour."); } catch { notify("Cette image n’a pas pu être lue."); }
  }
  function onDrop(e: DragEvent<HTMLDivElement>) { e.preventDefault(); setDrag(false); void takePhoto(e.dataTransfer.files[0]); }
  function saveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const changes: Partial<Account> = { name: v("name"), phone: v("phone"), bio: v("bio") };
    if (account.student) {
      const field = v("field");
      if (!FAMILIES.includes(field)) { notify("Choisis une filière dans la liste."); return; }
      changes.student = { university: v("university"), field, specialty: v("specialty") };
      onProfileSaved?.(v("name"), v("university"), field, v("specialty"));
    }
    patch(changes); notify("Informations enregistrées.");
  }
  return (<>
    <Heading eyebrow="Student World AI · Paramètres" title="Paramètres" description="Gère ton compte, ta confidentialité et ton expérience." />
    <div className="settings">
      <nav className="settings-nav" aria-label="Catégories de paramètres">
        {SECTIONS.map((s) => <button type="button" key={s.id} className={section === s.id ? "on" : ""} onClick={() => setSection(s.id)}><Sym>{s.icon}</Sym><span><strong>{s.label}</strong><small>{s.hint}</small></span></button>)}
      </nav>
      <div className="settings-body" key={section}>
        {section === "compte" && (<>
          <section className="card"><p className="eyebrow">Photo de profil</p><h2>Ta photo</h2>
            <div className={`dropzone ${drag ? "drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") fileRef.current?.click(); }}>
              <Avatar name={account.name} photo={account.photo} size={88} /><div><strong>Glisse une image ici</strong><small>ou clique pour en choisir une</small></div>
              <input ref={fileRef} className="cache" type="file" accept="image/*" onChange={(e) => { void takePhoto(e.target.files?.[0]); e.target.value = ""; }} /></div>
            {account.photo && <div><Btn kind="quiet" onClick={() => patch({ photo: undefined })}>Retirer la photo</Btn></div>}
          </section>
          <section className="card"><p className="eyebrow">Informations</p><h2>Informations personnelles</h2>
            <form className="form-stack" onSubmit={saveAccount}>
              <Field label={account.org ? "Nom de l’organisation" : "Nom complet"}><input name="name" defaultValue={account.name} required maxLength={120} /></Field>
              <Field label="Adresse e-mail (identifiant)"><input value={account.email} readOnly /></Field>
              <Field label="Numéro de téléphone"><input name="phone" type="tel" defaultValue={account.phone ?? ""} maxLength={30} placeholder="+000 00 00 00 00" /></Field>
              {account.student && <>
                <Field label="Établissement"><input name="university" defaultValue={account.student.university} required maxLength={120} /></Field>
                <Field label="Filière"><input name="field" list="settings-families" defaultValue={account.student.field} required onChange={(e) => setFamily(e.target.value)} /><datalist id="settings-families">{FAMILIES.map((f) => <option key={f} value={f} />)}</datalist></Field>
                <Field label="Spécialité"><input name="specialty" list="settings-spec" defaultValue={account.student.specialty} maxLength={120} /><datalist id="settings-spec">{(SPECIALTIES[family] ?? []).map((s) => <option key={s} value={s} />)}</datalist></Field></>}
              <Field label="À propos de toi"><textarea name="bio" rows={3} defaultValue={account.bio ?? ""} maxLength={300} /></Field>
              <div><Btn type="submit">Enregistrer</Btn></div>
            </form></section>
        </>)}
        {section === "langue" && <section className="card"><p className="eyebrow">Langue</p><h2>Paramètres de langue</h2>
          <div className="langue-settings">
            <div className="langue-setting-row">
              <div><strong>Langue de l’interface</strong><small>Sélectionne la langue dans laquelle l’interface s’affiche.</small></div>
              <div className="seg">
                <button type="button" className={language === "en" ? "on" : ""} onClick={() => setPref("uiLang", "en")}>Anglais</button>
                <button type="button" className={language === "fr" ? "on" : ""} onClick={() => setPref("uiLang", "fr")}>Français</button>
              </div>
            </div>
            <p className="muted small">Les textes du site s'adapteront à votre choix.</p>
          </div>
        </section>}
        {section === "notifications" && (
          <section className="card">
            <p className="eyebrow">Notifications</p>
            <h2>Préférences de notification</h2>
            <div className="setting-row">
              <span><strong>Notifications d'aide</strong><small>Recevoir de l'aide de la communauté</small></span>
              <input type="checkbox" checked={prefs.notifyHelp} onChange={(e) => setPref("notifyHelp", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>Notifications de messages</strong><small>Nouveaux messages de la communauté</small></span>
              <input type="checkbox" checked={prefs.notifyMessages} onChange={(e) => setPref("notifyMessages", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>Notifications d'offres</strong><small>Nouvelles opportunités et bourses</small></span>
              <input type="checkbox" checked={prefs.notifyOffers} onChange={(e) => setPref("notifyOffers", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>Toasts de réalisations</strong><small>Notifications de progression</small></span>
              <input type="checkbox" checked={prefs.achievementToasts} onChange={(e) => setPref("achievementToasts", e.target.checked)} />
            </div>
          </section>
        )}
        {section === "apparence" && (
          <section className="card">
            <p className="eyebrow">Apparence</p>
            <h2>Apparence et thème</h2>
            <div className="setting-row">
              <span><strong>Mode sombre</strong><small>Basculer entre thème clair et sombre</small></span>
              <input type="checkbox" checked={theme === "dark"} onChange={(e) => setPref("theme", e.target.checked ? "sombre" : "clair")} />
            </div>
            <div className="setting-row">
              <span><strong>Motion réduite</strong><small>Réduire les animations pour de meilleures performances</small></span>
              <input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => setPref("reduceMotion", e.target.checked)} />
            </div>
          </section>
        )}
        {section === "securite" && (
          <section className="card">
            <p className="eyebrow">Sécurité</p>
            <h2>Paramètres de sécurité</h2>
            <p className="muted">Les paramètres de sécurité complets seront disponibles prochainement.</p>
            <div>
              <Btn kind="quiet" onClick={() => notify("La réinitialisation du mot de passe sera disponible prochainement.")}>
                Réinitialiser le mot de passe
              </Btn>
            </div>
          </section>
        )}
        {section === "donnees" && (
          <section className="card">
            <p className="eyebrow">Données</p>
            <h2>Gestion des données</h2>
            <div className="setting-row">
              <span><strong>Présence partagée</strong><small>Autoriser les autres utilisateurs à voir ta présence</small></span>
              <input type="checkbox" checked={prefs.sharePresence} onChange={(e) => setPref("sharePresence", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>Afficher l'email</strong><small>Afficher ton adresse e-mail dans ton profil</small></span>
              <input type="checkbox" checked={prefs.showEmail} onChange={(e) => setPref("showEmail", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>Afficher le téléphone</strong><small>Afficher ton numéro de téléphone dans ton profil</small></span>
              <input type="checkbox" checked={prefs.showPhone} onChange={(e) => setPref("showPhone", e.target.checked)} />
            </div>
            <p className="muted small">
              Les modifications sont enregistrées localement sur cet appareil.
            </p>
          </section>
        )}
        {section === "apropos" && (
          <section className="card">
            <p className="eyebrow">À propos</p>
            <h2>À propos de Student World AI</h2>
            <div className="setting-row">
              <span>Version: 1.0.0</span>
            </div>
            <div className="setting-row">
              <span>Plateforme d'apprentissage collaboratif pour étudiants</span>
            </div>
            <div className="setting-row">
              <span>Copyright © 2024 Student World AI</span>
            </div>
          </section>
        )}
      </div>
    </div>
  </>);
}
void addLog;
