import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { addLog, prefsOf } from "./accounts";
import type { Account, Prefs } from "./accounts";
import { FAMILIES, SPECIALTIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Avatar, Btn, Field, Heading, Sym } from "./ui";
import { useTheme } from "./ThemeContext";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";
import type { PageId } from "./types";

type Section = "compte" | "langue" | "notifications" | "apparence" | "securite" | "donnees" | "apropos";
const SECTIONS: { id: Section; labelKey: string; icon: string; hintKey: string }[] = [
  { id: "compte", labelKey: "settingsSectionProfile", icon: "person", hintKey: "settingsHintProfile" },
  { id: "langue", labelKey: "settingsSectionLanguage", icon: "translate", hintKey: "settingsHintLanguage" },
  { id: "notifications", labelKey: "settingsSectionNotifications", icon: "notifications", hintKey: "settingsHintNotifications" },
  { id: "apparence", labelKey: "settingsSectionAppearance", icon: "palette", hintKey: "settingsHintAppearance" },
  { id: "securite", labelKey: "settingsSectionSecurity", icon: "lock", hintKey: "settingsHintSecurity" },
  { id: "donnees", labelKey: "settingsSectionData", icon: "folder", hintKey: "settingsHintData" },
  { id: "apropos", labelKey: "settingsSectionAbout", icon: "info", hintKey: "settingsHintAbout" },
];

const NAV_OPTIONS: { id: PageId; label: string; icon: string }[] = [
  { id: "tableau-de-bord", label: "Tableau de bord", icon: "dashboard" },
  { id: "opportunites", label: "Opportunités", icon: "work_outline" },
  { id: "suivi-candidatures", label: "Candidatures", icon: "assignment" },
  { id: "calendrier", label: "Calendrier", icon: "calendar_month" },
  { id: "bibliotheque", label: "Bibliothèque", icon: "auto_stories" },
  { id: "espace-travail", label: "Espace de travail", icon: "edit_note" },
  { id: "assistant-ia", label: "Assistant IA", icon: "smart_toy" },
  { id: "communaute", label: "Entraide", icon: "volunteer_activism" },
  { id: "messages", label: "Messages", icon: "chat" },
  { id: "progression", label: "Progression", icon: "military_tech" },
  { id: "notifications", label: "Notifications", icon: "notifications" },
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
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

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

  const toggleNav = (id: PageId) => {
    const current = prefs.mobileNav ?? [];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id].slice(0, 5);
    setPref("mobileNav", next);
  };

  async function takePhoto(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) { notify(t("settingsChooseImageError", language)); return; }
    try { patch({ photo: await resizeToDataUrl(file) }); notify(t("settingsPhotoUpdated", language)); } catch { notify(t("settingsImageReadError", language)); }
  }
  function onDrop(e: DragEvent<HTMLDivElement>) { e.preventDefault(); setDrag(false); void takePhoto(e.dataTransfer.files[0]); }
  function saveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const changes: Partial<Account> = { name: v("name"), phone: v("phone"), bio: v("bio") };
    if (account.student) {
      const field = v("field");
      if (!FAMILIES.includes(field)) { notify(t("settingsChooseFieldError", language)); return; }
      changes.student = { university: v("university"), field, specialty: v("specialty") };
      onProfileSaved?.(v("name"), v("university"), field, v("specialty"));
    }
    patch(changes); notify(t("settingsSaved", language));
  }
  return (<>
    <Heading eyebrow={`Student World AI · ${t("settingsTitle", language)}`} title={t("settingsTitle", language)} description={t("settingsDescription", language)} />
    <div className="settings">
      <nav className="settings-nav" aria-label={t("settingsTitle", language)}>
      {SECTIONS.map((s) => <button type="button" key={s.id} className={section === s.id ? "on" : ""} onClick={() => setSection(s.id)}><Sym>{s.icon}</Sym><span><strong>{t(s.labelKey, language)}</strong><small>{t(s.hintKey, language)}</small></span></button>)}
      </nav>
      <div className="settings-body" key={section}>
        {section === "compte" && (<>
        <section className="card"><p className="eyebrow">{t("settingsPhotoProfile", language)}</p><h2>{t("settingsYourPhoto", language)}</h2>
            <div className={`dropzone ${drag ? "drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") fileRef.current?.click(); }}>
            <Avatar name={account.name} photo={account.photo} size={88} /><div><strong>{t("settingsDropPhoto", language)}</strong><small>{t("settingsChoosePhoto", language)}</small></div>
              <input ref={fileRef} className="cache" type="file" accept="image/*" onChange={(e) => { void takePhoto(e.target.files?.[0]); e.target.value = ""; }} /></div>
          {account.photo && <div><Btn kind="quiet" onClick={() => patch({ photo: undefined })}>{t("settingsRemovePhoto", language)}</Btn></div>}
          </section>
        <section className="card"><p className="eyebrow">{t("settingsInformation", language)}</p><h2>{t("settingsPersonalInformation", language)}</h2>
            <form className="form-stack" onSubmit={saveAccount}>
            <Field label={account.org ? t("settingsOrganizationName", language) : t("settingsFullName", language)}><input name="name" defaultValue={account.name} required maxLength={120} /></Field>
            <Field label={t("settingsEmailId", language)}><input value={account.email} readOnly /></Field>
            <Field label={t("settingsPhone", language)}><input name="phone" type="tel" defaultValue={account.phone ?? ""} maxLength={30} placeholder="+000 00 00 00 00" /></Field>
              {account.student && <>
              <Field label={t("settingsUniversity", language)}><input name="university" defaultValue={account.student.university} required maxLength={120} /></Field>
              <Field label={t("settingsField", language)}><input name="field" list="settings-families" defaultValue={account.student.field} required onChange={(e) => setFamily(e.target.value)} /><datalist id="settings-families">{FAMILIES.map((f) => <option key={f} value={f} />)}</datalist></Field>
              <Field label={t("settingsSpecialty", language)}><input name="specialty" list="settings-spec" defaultValue={account.student.specialty} maxLength={120} /><datalist id="settings-spec">{(SPECIALTIES[family] ?? []).map((s) => <option key={s} value={s} />)}</datalist></Field></>}
            <Field label={t("settingsAboutYou", language)}><textarea name="bio" rows={3} defaultValue={account.bio ?? ""} maxLength={300} /></Field>
            <div><Btn type="submit">{t("settingsSave", language)}</Btn></div>
            </form></section>
        </>)}
        {section === "langue" && <section className="card"><p className="eyebrow">{t("language", language)}</p><h2>{t("settingsLanguageTitle", language)}</h2>
          <div className="langue-settings">
            <div className="langue-setting-row">
              <div><strong>{t("settingsInterfaceLanguage", language)}</strong><small>{t("settingsLanguageHelp", language)}</small></div>
              <div className="seg">
                <button type="button" className={language === "en" ? "on" : ""} onClick={() => setPref("uiLang", "en")}>{t("english", language)}</button>
                <button type="button" className={language === "fr" ? "on" : ""} onClick={() => setPref("uiLang", "fr")}>{t("french", language)}</button>
              </div>
            </div>
            <p className="muted small">{t("settingsLanguageSaved", language)}</p>
          </div>
        </section>}
        {section === "notifications" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionNotifications", language)}</p>
            <h2>{t("settingsNotificationsTitle", language)}</h2>
            <div className="setting-row">
              <span><strong>{t("settingsHelpNotifications", language)}</strong><small>{t("settingsHelpNotificationsHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.notifyHelp} onChange={(e) => setPref("notifyHelp", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsMessageNotifications", language)}</strong><small>{t("settingsMessageNotificationsHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.notifyMessages} onChange={(e) => setPref("notifyMessages", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsOfferNotifications", language)}</strong><small>{t("settingsOfferNotificationsHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.notifyOffers} onChange={(e) => setPref("notifyOffers", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsAchievementToasts", language)}</strong><small>{t("settingsProgressNotifications", language)}</small></span>
              <input type="checkbox" checked={prefs.achievementToasts} onChange={(e) => setPref("achievementToasts", e.target.checked)} />
            </div>
          </section>
        )}
        {section === "apparence" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionAppearance", language)}</p>
            <h2>{t("settingsAppearanceTitle", language)}</h2>
            <div className="setting-row">
              <span><strong>{t("settingsDarkMode", language)}</strong><small>{t("settingsThemeToggle", language)}</small></span>
              <input type="checkbox" checked={theme === "dark"} onChange={(e) => setPref("theme", e.target.checked ? "sombre" : "clair")} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsReducedMotion", language)}</strong><small>{t("settingsReducedMotionHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => setPref("reduceMotion", e.target.checked)} />
            </div>
            {account.role === "student" && (
              <div className="setting-stack">
                <span><strong>Barre de navigation mobile</strong><small>Choisis jusqu'à 5 pages fréquentes à afficher en bas.</small></span>
                <div className="nav-picker">
                  {NAV_OPTIONS.map((opt) => (
                    <button key={opt.id} type="button" className={`nav-chip ${prefs.mobileNav?.includes(opt.id) ? "on" : ""}`} onClick={() => toggleNav(opt.id)}>
                      <Sym>{opt.icon}</Sym><span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
        {section === "securite" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionSecurity", language)}</p>
            <h2>{t("settingsSecurityTitle", language)}</h2>
            <p className="muted">{t("settingsSecuritySoon", language)}</p>
            <div>
              <Btn kind="quiet" onClick={() => notify(t("settingsResetPasswordSoon", language))}>
                {t("settingsResetPassword", language)}
              </Btn>
              {/* NEW: Change password feature */}
              {showChangePassword && (
                <div className="setting-form">
                  <div className="setting-row">
                    <span><strong>{t("settingsNewPassword", language)}</strong></span>
                    <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  </div>
                  <div className="setting-row">
                    <span><strong>{t("settingsConfirmPassword", language)}</strong></span>
                    <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  </div>
                  <Btn kind="primary" onClick={() => {
                    if (newPassword !== confirmPassword) {
                      notify(t("settingsPasswordMismatch", language));
                    } else {
                      // TODO: Call backend to update password
                      notify(t("settingsPasswordUpdated", language));
                      setShowChangePassword(false);
                      setNewPassword("");
                      setConfirmPassword("");
                    }
                  }}>
                    {t("settingsSavePassword", language)}
                  </Btn>
                </div>
              )}
            </div>
          </section>
        )}
        {section === "donnees" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionData", language)}</p>
            <h2>{t("settingsDataTitle", language)}</h2>
            <div className="setting-row">
              <span><strong>{t("settingsSharePresence", language)}</strong><small>{t("settingsSharePresenceHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.sharePresence} onChange={(e) => setPref("sharePresence", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsShowEmail", language)}</strong><small>{t("settingsShowEmailHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.showEmail} onChange={(e) => setPref("showEmail", e.target.checked)} />
            </div>
            <div className="setting-row">
              <span><strong>{t("settingsShowPhone", language)}</strong><small>{t("settingsShowPhoneHelp", language)}</small></span>
              <input type="checkbox" checked={prefs.showPhone} onChange={(e) => setPref("showPhone", e.target.checked)} />
            </div>
            <p className="muted small">
              {t("settingsLocalStorage", language)}
            </p>
          </section>
        )}
        {section === "apparence" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionAppearance", language)}</p>
            <h2>{t("settingsAppearanceTitle", language)}</h2>
            <div className="setting-row">
              <span><strong>{t("navShowFrequent", language)}</strong></span>
              <select
                onChange={(e) => setPref("navOrder", e.target.value as "frequent" | "custom")}
                defaultValue={prefs.navOrder ?? "frequent"}
              >
                <option value="frequent">{t("navShowFrequent", language)}</option>
                <option value="custom">{t("navCustomOrder", language)}</option>
              </select>
            </div>
            <div className="setting-row">
              <span><strong>{t("navNavigationPreference", language)}</strong></span>
              <p className="muted small">
                {t("navMostVisited", language)}: pages les plus visitées en premier
              </p>
            </div>
          </section>
        )}
        {section === "apropos" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionAbout", language)}</p>
            <h2>{t("settingsAboutTitle", language)}</h2>
            <div className="setting-row">
              <span>{t("settingsVersion", language)}: 1.0.0</span>
            </div>
            <div className="setting-row">
              <span>{t("settingsAboutPlatform", language)}</span>
            </div>
            <div className="setting-row">
              <span>{t("settingsCopyright", language)} © 2024 Student World AI</span>
            </div>
          </section>
        )}
      </div>
    </div>
  </>);
}
void addLog;
void addLog;
