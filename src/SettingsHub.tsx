import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { passwordProblem, prefsOf } from "./accounts";
import type { Account, Prefs } from "./accounts";
import { updateCurrentPassword } from "./firebaseAuth";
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

const NAV_OPTIONS: { id: PageId; labelKey: string; icon: string }[] = [
  { id: "tableau-de-bord", labelKey: "dashboard", icon: "dashboard" },
  { id: "opportunites", labelKey: "opportunities", icon: "work_outline" },
  { id: "suivi-candidatures", labelKey: "applicationTracking", icon: "assignment" },
  { id: "calendrier", labelKey: "calendar", icon: "calendar_month" },
  { id: "bibliotheque", labelKey: "library", icon: "auto_stories" },
  { id: "espace-travail", labelKey: "workspace", icon: "edit_note" },
  { id: "assistant-ia", labelKey: "assistantIA", icon: "smart_toy" },
  { id: "communaute", labelKey: "peerSupport", icon: "volunteer_activism" },
  { id: "messages", labelKey: "messages", icon: "chat" },
  { id: "progression", labelKey: "progress", icon: "military_tech" },
  { id: "notifications", labelKey: "notifications", icon: "notifications" },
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
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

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
  const resolveField = (value: string) => {
    const idx = FAMILIES.findIndex((field, optionIndex) =>
      field === value ||
      t(`authFieldOption${optionIndex}`, language) === value ||
      t(`authFieldOption${optionIndex}`, language === "en" ? "fr" : "en") === value,
    );
    return idx < 0 ? "" : FAMILIES[idx] ?? "";
  };
  const fieldLabel = (field: string) => {
    const idx = FAMILIES.indexOf(field);
    return idx < 0 ? field : t(`authFieldOption${idx}`, language);
  };
  function saveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const changes: Partial<Account> = { name: v("name"), phone: v("phone"), bio: v("bio") };
    if (account.student) {
      const field = resolveField(v("field"));
      if (!field) { notify(t("settingsChooseFieldError", language)); return; }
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
              <Field label={t("settingsField", language)}><input name="field" list="settings-families" defaultValue={fieldLabel(account.student.field)} required onChange={(e) => setFamily(resolveField(e.target.value) || e.target.value)} /><datalist id="settings-families">{FAMILIES.map((f, index) => <option key={f} value={t(`authFieldOption${index}`, language)} />)}</datalist></Field>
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
              <>
                <div className="setting-row">
                  <span><strong>{t("navShowFrequent", language)}</strong></span>
                  <select
                    onChange={(e) => setPref("navOrder", e.target.value as "frequent" | "custom")}
                    value={prefs.navOrder ?? "frequent"}
                  >
                    <option value="frequent">{t("navShowFrequent", language)}</option>
                    <option value="custom">{t("navCustomOrder", language)}</option>
                  </select>
                </div>
                <div className="setting-row">
                  <span><strong>{t("navNavigationPreference", language)}</strong></span>
                  <p className="muted small">
                    {t("navMostVisited", language)}: {language === "fr" ? "pages les plus visitées en premier" : "most visited pages first"}
                  </p>
                </div>
                <div className="setting-stack">
                  <span><strong>{language === "fr" ? "Barre de navigation mobile" : "Mobile navigation bar"}</strong><small>{language === "fr" ? "Choisis jusqu’à 5 pages fréquentes à afficher en bas." : "Pick up to 5 frequent pages to display at the bottom."}</small></span>
                  <div className="nav-picker">
                    {NAV_OPTIONS.map((opt) => (
                      <button key={opt.id} type="button" className={`nav-chip ${prefs.mobileNav?.includes(opt.id) ? "on" : ""}`} onClick={() => toggleNav(opt.id)}>
                        <Sym>{opt.icon}</Sym><span>{t(opt.labelKey, language)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
        {section === "securite" && (
          <section className="card">
            <p className="eyebrow">{t("settingsSectionSecurity", language)}</p>
            <h2>{t("settingsSecurityTitle", language)}</h2>
            <p className="muted">{language === "fr" ? "Modifie ton mot de passe à tout moment pour sécuriser ton compte." : "Update your password at any time to keep your account secure."}</p>
            <div>
              <Btn kind="quiet" onClick={() => setShowChangePassword((prev) => !prev)}>
                {t("settingsResetPassword", language)}
              </Btn>
              {showChangePassword && (
                <form className="setting-form" onSubmit={(e) => {
                  e.preventDefault();
                  if (savingPassword) return;
                  if (!currentPassword) {
                    notify(language === "fr" ? "Entre ton mot de passe actuel." : "Enter your current password.");
                    return;
                  }
                  const problem = passwordProblem(newPassword);
                  if (problem) {
                    notify(problem);
                    return;
                  }
                  if (newPassword !== confirmPassword) {
                    notify(t("settingsPasswordMismatch", language));
                    return;
                  }
                  setSavingPassword(true);
                  void updateCurrentPassword(currentPassword, newPassword)
                    .then(() => {
                      notify(t("settingsPasswordUpdated", language));
                      setShowChangePassword(false);
                      setCurrentPassword("");
                      setNewPassword("");
                      setConfirmPassword("");
                    })
                    .catch((error: unknown) => {
                      notify(error instanceof Error ? error.message : (language === "fr" ? "Impossible de mettre à jour le mot de passe." : "Unable to update password."));
                    })
                    .finally(() => setSavingPassword(false));
                }}>
                  <div className="setting-row">
                    <span><strong>{language === "fr" ? "Mot de passe actuel" : "Current password"}</strong></span>
                    <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                  </div>
                  <div className="setting-row">
                    <span><strong>{t("settingsNewPassword", language)}</strong></span>
                    <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                  </div>
                  <div className="setting-row">
                    <span><strong>{t("settingsConfirmPassword", language)}</strong></span>
                    <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
                  </div>
                  <Btn type="submit" kind="primary" disabled={savingPassword}>
                    {savingPassword ? (language === "fr" ? "Enregistrement…" : "Saving…") : t("settingsSavePassword", language)}
                  </Btn>
                </form>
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
              <span>{t("settingsCopyright", language)} © {new Date().getFullYear()} Student World AI</span>
            </div>
          </section>
        )}
      </div>
    </div>
  </>);
}
