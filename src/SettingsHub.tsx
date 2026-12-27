import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { passwordProblem, prefsOf } from "./accounts";
import type { Account, Prefs } from "./accounts";
import {
  cleanupPhoneRecaptcha,
  confirmPhoneSmsVerification,
  startPhoneSmsVerification,
  updateCurrentPassword,
} from "./firebaseAuth";
import type { PhoneSmsSession } from "./firebaseAuth";
import { FAMILIES, SPECIALTIES } from "./families";
import type { SpaceProps } from "./OrgSpace";
import { Avatar, Badge, Btn, Field, Heading, SiteLogo, Sym } from "./ui";
import { useTheme } from "./ThemeContext";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";
import { toUserErrorMessage } from "./userErrors";
import type { PageId } from "./types";

type Section = "compte" | "apparence" | "langue" | "notifications" | "securite" | "donnees" | "apropos";

interface DialCountry {
  code: string;
  dial: string;
  flag: string;
  nameFr: string;
  nameEn: string;
  sample: string;
  stripLeadingZero?: boolean;
}

const DIAL_COUNTRIES: DialCountry[] = [
  { code: "BJ", dial: "+229", flag: "🇧🇯", nameFr: "Bénin", nameEn: "Benin", sample: "01 97 00 00 00", stripLeadingZero: false },
  { code: "FR", dial: "+33", flag: "🇫🇷", nameFr: "France", nameEn: "France", sample: "06 12 34 56 78", stripLeadingZero: true },
  { code: "CI", dial: "+225", flag: "🇨🇮", nameFr: "Côte d'Ivoire", nameEn: "Côte d'Ivoire", sample: "01 02 03 04 05", stripLeadingZero: false },
  { code: "SN", dial: "+221", flag: "🇸🇳", nameFr: "Sénégal", nameEn: "Senegal", sample: "77 123 45 67", stripLeadingZero: false },
  { code: "TG", dial: "+228", flag: "🇹🇬", nameFr: "Togo", nameEn: "Togo", sample: "90 12 34 56", stripLeadingZero: false },
  { code: "BF", dial: "+226", flag: "🇧🇫", nameFr: "Burkina Faso", nameEn: "Burkina Faso", sample: "70 12 34 56", stripLeadingZero: false },
  { code: "ML", dial: "+223", flag: "🇲🇱", nameFr: "Mali", nameEn: "Mali", sample: "70 12 34 56", stripLeadingZero: false },
  { code: "NE", dial: "+227", flag: "🇳🇪", nameFr: "Niger", nameEn: "Niger", sample: "90 12 34 56", stripLeadingZero: false },
  { code: "GN", dial: "+224", flag: "🇬🇳", nameFr: "Guinée", nameEn: "Guinea", sample: "622 12 34 56", stripLeadingZero: false },
  { code: "CM", dial: "+237", flag: "🇨🇲", nameFr: "Cameroun", nameEn: "Cameroon", sample: "6 70 12 34 56", stripLeadingZero: false },
  { code: "GA", dial: "+241", flag: "🇬🇦", nameFr: "Gabon", nameEn: "Gabon", sample: "06 12 34 56", stripLeadingZero: false },
  { code: "CG", dial: "+242", flag: "🇨🇬", nameFr: "Congo", nameEn: "Congo", sample: "06 123 45 67", stripLeadingZero: false },
  { code: "CD", dial: "+243", flag: "🇨🇩", nameFr: "RD Congo", nameEn: "DR Congo", sample: "81 234 56 78", stripLeadingZero: true },
  { code: "MA", dial: "+212", flag: "🇲🇦", nameFr: "Maroc", nameEn: "Morocco", sample: "06 12 34 56 78", stripLeadingZero: true },
  { code: "TN", dial: "+216", flag: "🇹🇳", nameFr: "Tunisie", nameEn: "Tunisia", sample: "20 123 456", stripLeadingZero: false },
  { code: "DZ", dial: "+213", flag: "🇩🇿", nameFr: "Algérie", nameEn: "Algeria", sample: "05 51 23 45 67", stripLeadingZero: true },
  { code: "BE", dial: "+32", flag: "🇧🇪", nameFr: "Belgique", nameEn: "Belgium", sample: "0470 12 34 56", stripLeadingZero: true },
  { code: "CH", dial: "+41", flag: "🇨🇭", nameFr: "Suisse", nameEn: "Switzerland", sample: "079 123 45 67", stripLeadingZero: true },
  { code: "CA", dial: "+1", flag: "🇨🇦", nameFr: "Canada / USA", nameEn: "Canada / USA", sample: "514 555 0199", stripLeadingZero: false },
  { code: "GB", dial: "+44", flag: "🇬🇧", nameFr: "Royaume-Uni", nameEn: "United Kingdom", sample: "07700 900077", stripLeadingZero: true },
  { code: "DE", dial: "+49", flag: "🇩🇪", nameFr: "Allemagne", nameEn: "Germany", sample: "0151 23456789", stripLeadingZero: true },
  { code: "ES", dial: "+34", flag: "🇪🇸", nameFr: "Espagne", nameEn: "Spain", sample: "612 34 56 78", stripLeadingZero: false },
  { code: "IT", dial: "+39", flag: "🇮🇹", nameFr: "Italie", nameEn: "Italy", sample: "312 345 6789", stripLeadingZero: false },
  { code: "OTHER", dial: "+", flag: "🌍", nameFr: "Autre pays", nameEn: "Other country", sample: "229 01 97 00 00", stripLeadingZero: false },
];

const SORTED_MATCH_COUNTRIES = [...DIAL_COUNTRIES]
  .filter((c) => c.dial.length > 1)
  .sort((a, b) => b.dial.length - a.dial.length);

function splitPhoneWithDial(raw: string): { dial: string; local: string } {
  const cleaned = raw.trim().replace(/^00/, "+");
  if (!cleaned) return { dial: DIAL_COUNTRIES[0]!.dial, local: "" };
  const compact = cleaned.replace(/[\s().-]+/g, "");
  if (compact.startsWith("+")) {
    const matched = SORTED_MATCH_COUNTRIES.find((c) => compact.startsWith(c.dial));
    if (matched) {
      return { dial: matched.dial, local: compact.slice(matched.dial.length) };
    }
    return { dial: "+", local: compact.slice(1) };
  }
  return { dial: DIAL_COUNTRIES[0]!.dial, local: cleaned };
}

function combinePhoneWithDial(dial: string, local: string): string {
  let digits = local.replace(/\D/g, "");
  if (!digits) return "";
  if (dial === "+") return `+${digits}`;
  const meta = DIAL_COUNTRIES.find((c) => c.dial === dial);
  if (meta?.stripLeadingZero && digits.startsWith("0")) {
    digits = digits.replace(/^0+/, "");
  }
  return digits ? `${dial}${digits}` : "";
}

const SECTIONS: { id: Section; labelKey: string; icon: string; hintKey: string }[] = [
  { id: "compte", labelKey: "settingsSectionProfile", icon: "person", hintKey: "settingsHintProfile" },
  { id: "apparence", labelKey: "settingsSectionAppearance", icon: "palette", hintKey: "settingsHintAppearance" },
  { id: "langue", labelKey: "settingsSectionLanguage", icon: "translate", hintKey: "settingsHintLanguage" },
  { id: "notifications", labelKey: "settingsSectionNotifications", icon: "notifications", hintKey: "settingsHintNotifications" },
  { id: "securite", labelKey: "settingsSectionSecurity", icon: "lock", hintKey: "settingsHintSecurity" },
  { id: "donnees", labelKey: "settingsSectionData", icon: "folder", hintKey: "settingsHintData" },
  { id: "apropos", labelKey: "settingsSectionAbout", icon: "info", hintKey: "settingsHintAbout" },
];

const NAV_OPTIONS: { id: PageId; labelKey: string; icon: string }[] = [
  { id: "opportunites", labelKey: "opportunities", icon: "work_outline" },
  { id: "suivi-candidatures", labelKey: "applicationTracking", icon: "assignment" },
  { id: "calendrier", labelKey: "calendar", icon: "calendar_month" },
  { id: "suivi-etudes", labelKey: "studyTracking", icon: "psychology" },
  { id: "bibliotheque", labelKey: "library", icon: "auto_stories" },
  { id: "espace-travail", labelKey: "workspace", icon: "edit_note" },
  { id: "assistant-ia", labelKey: "assistantIA", icon: "smart_toy" },
  { id: "apprentissage-langues", labelKey: "languages", icon: "translate" },
  { id: "communaute", labelKey: "peerSupport", icon: "volunteer_activism" },
  { id: "messages", labelKey: "messages", icon: "chat" },
  { id: "progression", labelKey: "progress", icon: "military_tech" },
  { id: "notifications", labelKey: "notifications", icon: "notifications" },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`st-switch ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="st-switch-thumb" />
    </button>
  );
}

function SettingRow({
  icon,
  title,
  hint,
  control,
}: {
  icon: string;
  title: string;
  hint?: string;
  control: React.ReactNode;
}) {
  return (
    <div className="st-row">
      <div className="st-row-lead">
        <span className="st-row-icon"><Sym>{icon}</Sym></span>
        <div className="st-row-copy">
          <strong>{title}</strong>
          {hint && <small>{hint}</small>}
        </div>
      </div>
      <div className="st-row-control">{control}</div>
    </div>
  );
}

function resizeToDataUrl(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      canvas.getContext("2d")?.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}

export default function SettingsHub({
  account,
  update,
  notify,
  onProfileSaved,
}: SpaceProps & { onProfileSaved?: (name: string, university: string, field: string, specialty: string) => void }) {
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
  const [confirmResetLang, setConfirmResetLang] = useState(false);
  const initialParsedPhone = splitPhoneWithDial(account.phone ?? "");
  const [smsDial, setSmsDial] = useState(initialParsedPhone.dial);
  const [smsLocal, setSmsLocal] = useState(initialParsedPhone.local);
  const [smsCode, setSmsCode] = useState("");
  const [smsSession, setSmsSession] = useState<PhoneSmsSession | null>(null);
  const [smsSending, setSmsSending] = useState(false);
  const [smsConfirming, setSmsConfirming] = useState(false);
  const [smsError, setSmsError] = useState("");

  useEffect(() => {
    const parsed = splitPhoneWithDial(account.phone ?? "");
    setSmsDial(parsed.dial);
    setSmsLocal(parsed.local);
  }, [account.phone]);

  useEffect(() => () => cleanupPhoneRecaptcha(), []);

  const smsCombinedPhone = combinePhoneWithDial(smsDial, smsLocal);
  const activeCountryMeta = DIAL_COUNTRIES.find((c) => c.dial === smsDial) ?? DIAL_COUNTRIES[0]!;

  function handleLocalPhoneInput(rawInput: string) {
    setSmsError("");
    const trimmed = rawInput.trim();
    if (trimmed.startsWith("+") && trimmed.replace(/[\s().-]+/g, "").length >= 4) {
      const parsed = splitPhoneWithDial(trimmed);
      setSmsDial(parsed.dial);
      setSmsLocal(parsed.local);
      return;
    }
    setSmsLocal(rawInput);
  }

  async function handleSendSmsCode() {
    if (smsSending) return;
    setSmsError("");
    setSmsSending(true);
    try {
      const session = await startPhoneSmsVerification(smsCombinedPhone, "st-sms-recaptcha");
      setSmsSession(session);
      setSmsCode("");
      notify(isFr ? "Code SMS envoyé ! Vérifie tes messages." : "SMS code sent! Check your messages.");
    } catch (error) {
      setSmsError(toUserErrorMessage(error, language, "auth"));
    } finally {
      setSmsSending(false);
    }
  }

  async function handleConfirmSmsCode() {
    if (!smsSession || smsConfirming) return;
    setSmsError("");
    setSmsConfirming(true);
    try {
      const verifiedPhone = await confirmPhoneSmsVerification(smsSession, smsCode);
      patch({ phone: verifiedPhone, phoneVerified: true });
      const parsed = splitPhoneWithDial(verifiedPhone);
      setSmsDial(parsed.dial);
      setSmsLocal(parsed.local);
      setSmsSession(null);
      setSmsCode("");
      notify(isFr ? "Numéro de téléphone vérifié par SMS ✓" : "Phone number verified via SMS ✓");
    } catch (error) {
      setSmsError(toUserErrorMessage(error, language, "auth"));
    } finally {
      setSmsConfirming(false);
    }
  }

  const isFr = language === "fr";
  const roleLabel = account.role === "student"
    ? (isFr ? "Étudiant" : "Student")
    : account.role === "organization"
      ? (isFr ? "Organisation" : "Organization")
      : (isFr ? "Administration" : "Admin");

  const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    update((s) => ({
      ...s,
      accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, prefs: { ...(a.prefs ?? {}), [key]: value } } : a)),
    }));
    if (key === "theme") setTheme(value === "sombre" ? "dark" : "light");
    if (key === "uiLang") setLanguage(value as "en" | "fr");
  };

  const patch = (changes: Partial<Account>) =>
    update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, ...changes } : a)) }));

  const pinnedSlots: PageId[] = (prefs.mobileNav ?? []).filter((id) => id !== "tableau-de-bord").slice(0, 3);
  const toggleNav = (id: PageId) => {
    if (id === "tableau-de-bord") return;
    const next = pinnedSlots.includes(id)
      ? pinnedSlots.filter((x) => x !== id)
      : pinnedSlots.length >= 3
        ? [...pinnedSlots.slice(1), id]
        : [...pinnedSlots, id];
    setPref("mobileNav", ["tableau-de-bord", ...next]);
    setPref("navOrder", "custom");
  };

  function exportMyData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: account.id, name: account.name, email: account.email, role: account.role, student: account.student, prefs: account.prefs },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `student-world-ai-${account.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(isFr ? "Tes paramètres et ton profil ont été exportés en JSON." : "Your profile and settings were exported as JSON.");
  }

  function resetLocalLang() {
    try {
      window.localStorage.removeItem(`student-world-ai.duolang.v1.${account.id}`);
      window.localStorage.removeItem("nav-frequencies");
    } catch { /* ignore */ }
    setConfirmResetLang(false);
    notify(isFr ? "Progression locale des langues et fréquences réinitialisées." : "Local language progress and frequencies reset.");
  }

  async function takePhoto(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) { notify(t("settingsChooseImageError", language)); return; }
    try { patch({ photo: await resizeToDataUrl(file) }); notify(t("settingsPhotoUpdated", language)); } catch { notify(t("settingsImageReadError", language)); }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDrag(false);
    void takePhoto(e.dataTransfer.files[0]);
  }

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
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const nextPhone = v("phone");
    const phoneChanged = nextPhone !== (account.phone ?? "").trim();
    const changes: Partial<Account> = {
      name: v("name"),
      phone: nextPhone,
      ...(phoneChanged ? { phoneVerified: false } : {}),
      bio: v("bio"),
    };
    if (account.student) {
      const field = resolveField(v("field"));
      if (!field) { notify(t("settingsChooseFieldError", language)); return; }
      changes.student = { university: v("university"), field, specialty: v("specialty") };
      onProfileSaved?.(v("name"), v("university"), field, v("specialty"));
    }
    patch(changes);
    notify(t("settingsSaved", language));
  }

  const smsVerificationBox = (
    <div className="st-sms-box">
      <div className="st-sms-head">
        <div className="st-sms-title">
          <span className="st-row-icon"><Sym>sms</Sym></span>
          <div>
            <strong>{isFr ? "Vérification du numéro par SMS" : "SMS phone verification"}</strong>
            <small>
              {isFr
                ? "Choisis ton pays à gauche puis saisis ton numéro sans retaper l’indicatif."
                : "Select your country on the left then enter your local phone number."}
            </small>
          </div>
        </div>
        <Badge tone={account.phoneVerified ? "ok" : "warn"}>
          <Sym>{account.phoneVerified ? "verified" : "info"}</Sym>{" "}
          {account.phoneVerified ? (isFr ? "Vérifié par SMS" : "SMS verified") : (isFr ? "Non vérifié" : "Not verified")}
        </Badge>
      </div>
      <div className="st-sms-controls">
        <div className="st-phone-combo">
          <select
            className="st-phone-country"
            value={smsDial}
            onChange={(e) => { setSmsDial(e.target.value); setSmsError(""); }}
            aria-label={isFr ? "Indicatif du pays" : "Country dial code"}
          >
            {DIAL_COUNTRIES.map((c) => (
              <option key={c.code} value={c.dial}>
                {c.flag} {isFr ? c.nameFr : c.nameEn} ({c.dial === "+" ? "+" : c.dial})
              </option>
            ))}
          </select>
          <input
            className="st-phone-input"
            type="tel"
            value={smsLocal}
            onChange={(e) => handleLocalPhoneInput(e.target.value)}
            placeholder={activeCountryMeta.sample}
            aria-label={t("settingsPhone", language)}
            maxLength={24}
          />
        </div>
        <Btn kind="secondary" disabled={smsSending || !smsCombinedPhone} onClick={() => { void handleSendSmsCode(); }}>
          {smsSending ? (isFr ? "Envoi SMS…" : "Sending SMS…") : smsSession ? (isFr ? "Renvoyer le code" : "Resend code") : (isFr ? "Envoyer le code SMS" : "Send SMS code")}
        </Btn>
      </div>
      {smsSession && (
        <div className="st-sms-controls">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={smsCode}
            onChange={(e) => { setSmsCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setSmsError(""); }}
            placeholder={isFr ? "Code à 6 chiffres reçu par SMS" : "6-digit SMS code"}
            aria-label={isFr ? "Code de vérification SMS" : "SMS verification code"}
            maxLength={6}
          />
          <Btn kind="primary" disabled={smsConfirming || smsCode.length < 6} onClick={() => { void handleConfirmSmsCode(); }}>
            {smsConfirming ? (isFr ? "Vérification…" : "Verifying…") : (isFr ? "Valider le code SMS" : "Verify SMS code")}
          </Btn>
        </div>
      )}
      {smsError && (
        <p className="st-sms-error" role="alert">
          <Sym>error</Sym> <span>{smsError}</span>
        </p>
      )}
      <div id="st-sms-recaptcha" />
    </div>
  );

  return (
    <div className="st-page">
      <Heading
        eyebrow={`Student World AI · ${t("settingsTitle", language)}`}
        title={t("settingsTitle", language)}
        description={t("settingsDescription", language)}
      />

      <div className="st-layout">
        <aside className="st-rail">
          <div className="st-rail-user">
            <Avatar name={account.name} photo={account.photo} size={42} />
            <div className="st-rail-user-copy">
              <strong>{account.name}</strong>
              <small>{roleLabel}</small>
            </div>
          </div>

          <nav className="st-nav" aria-label={t("settingsTitle", language)}>
            {SECTIONS.map((s) => (
              <button
                type="button"
                key={s.id}
                className={`st-nav-btn ${section === s.id ? "is-active" : ""}`}
                onClick={() => setSection(s.id)}
              >
                <span className="st-nav-icon"><Sym>{s.icon}</Sym></span>
                <span className="st-nav-copy">
                  <strong>{t(s.labelKey, language)}</strong>
                  <small>{t(s.hintKey, language)}</small>
                </span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="st-content" key={section}>
          {section === "compte" && (
            <>
              <section
                className={`st-card st-profile-hero ${drag ? "is-drag" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
              >
                <button
                  type="button"
                  className="st-avatar-btn"
                  onClick={() => fileRef.current?.click()}
                  aria-label={t("settingsChoosePhoto", language)}
                >
                  <Avatar name={account.name} photo={account.photo} size={80} />
                  <span className="st-avatar-badge"><Sym>photo_camera</Sym></span>
                </button>
                <div className="st-profile-meta">
                  <h2>{account.name}</h2>
                  <p>{account.email}</p>
                  <div className="st-profile-actions">
                    <Btn kind="secondary" onClick={() => fileRef.current?.click()}>
                      {isFr ? "Changer la photo" : "Change photo"}
                    </Btn>
                    {account.photo && (
                      <Btn kind="quiet" onClick={() => patch({ photo: undefined })}>
                        {t("settingsRemovePhoto", language)}
                      </Btn>
                    )}
                  </div>
                </div>
                <input
                  ref={fileRef}
                  className="cache"
                  type="file"
                  accept="image/*"
                  onChange={(e) => { void takePhoto(e.target.files?.[0]); e.target.value = ""; }}
                />
              </section>

              <section className="st-card">
                <header className="st-card-head">
                  <h3>{t("settingsPersonalInformation", language)}</h3>
                  <p>{t("settingsHintProfile", language)}</p>
                </header>
                <form className="st-form" onSubmit={saveAccount}>
                  <div className="st-form-grid">
                    <Field label={account.org ? t("settingsOrganizationName", language) : t("settingsFullName", language)}>
                      <input name="name" defaultValue={account.name} required maxLength={120} />
                    </Field>
                    <Field label={t("settingsEmailId", language)}>
                      <input value={account.email} readOnly />
                    </Field>
                    <Field label={t("settingsPhone", language)}>
                      <div className="st-phone-combo">
                        <select
                          className="st-phone-country"
                          value={smsDial}
                          onChange={(e) => { setSmsDial(e.target.value); setSmsError(""); }}
                          aria-label={isFr ? "Indicatif du pays" : "Country dial code"}
                        >
                          {DIAL_COUNTRIES.map((c) => (
                            <option key={c.code} value={c.dial}>
                              {c.flag} {isFr ? c.nameFr : c.nameEn} ({c.dial === "+" ? "+" : c.dial})
                            </option>
                          ))}
                        </select>
                        <input
                          className="st-phone-input"
                          type="tel"
                          value={smsLocal}
                          onChange={(e) => handleLocalPhoneInput(e.target.value)}
                          placeholder={activeCountryMeta.sample}
                          maxLength={24}
                        />
                        <input type="hidden" name="phone" value={smsCombinedPhone} />
                      </div>
                    </Field>
                    {account.student && (
                      <>
                        <Field label={t("settingsUniversity", language)}>
                          <input name="university" defaultValue={account.student.university} required maxLength={120} />
                        </Field>
                        <Field label={t("settingsField", language)}>
                          <input
                            name="field"
                            list="settings-families"
                            defaultValue={fieldLabel(account.student.field)}
                            required
                            onChange={(e) => setFamily(resolveField(e.target.value) || e.target.value)}
                          />
                          <datalist id="settings-families">
                            {FAMILIES.map((f, index) => <option key={f} value={t(`authFieldOption${index}`, language)} />)}
                          </datalist>
                        </Field>
                        <Field label={t("settingsSpecialty", language)}>
                          <input name="specialty" list="settings-spec" defaultValue={account.student.specialty} maxLength={120} />
                          <datalist id="settings-spec">
                            {(SPECIALTIES[family] ?? []).map((s) => <option key={s} value={s} />)}
                          </datalist>
                        </Field>
                      </>
                    )}
                  </div>
                  <Field label={t("settingsAboutYou", language)}>
                    <textarea name="bio" rows={3} defaultValue={account.bio ?? ""} maxLength={300} placeholder={isFr ? "Présente-toi en quelques mots…" : "Tell others a bit about you…"} />
                  </Field>
                  <div className="st-form-foot">
                    <Btn type="submit">{t("settingsSave", language)}</Btn>
                  </div>
                </form>
                {smsVerificationBox}
              </section>
            </>
          )}

          {section === "apparence" && (
            <>
              <section className="st-card">
                <header className="st-card-head">
                  <h3>{isFr ? "Thème visuel" : "Visual theme"}</h3>
                  <p>{isFr ? "Choisis une ambiance confortable pour lire de jour comme de nuit." : "Pick a comfortable contrast palette for day and night."}</p>
                </header>
                <div className="st-theme-grid">
                  <button
                    type="button"
                    className={`st-theme-card ${theme === "light" ? "is-active" : ""}`}
                    onClick={() => setPref("theme", "clair")}
                  >
                    <div className="st-theme-preview is-light" aria-hidden="true">
                      <span className="st-pv-bar" />
                      <div className="st-pv-cols">
                        <span className="st-pv-side" />
                        <span className="st-pv-main"><i /><b /></span>
                      </div>
                    </div>
                    <div className="st-theme-label">
                      <Sym>light_mode</Sym>
                      <strong>{isFr ? "Clair" : "Light"}</strong>
                      {theme === "light" && <span className="st-check"><Sym>check</Sym></span>}
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`st-theme-card ${theme === "dark" ? "is-active" : ""}`}
                    onClick={() => setPref("theme", "sombre")}
                  >
                    <div className="st-theme-preview is-dark" aria-hidden="true">
                      <span className="st-pv-bar" />
                      <div className="st-pv-cols">
                        <span className="st-pv-side" />
                        <span className="st-pv-main"><i /><b /></span>
                      </div>
                    </div>
                    <div className="st-theme-label">
                      <Sym>dark_mode</Sym>
                      <strong>{isFr ? "Sombre ardoise" : "Dark slate"}</strong>
                      {theme === "dark" && <span className="st-check"><Sym>check</Sym></span>}
                    </div>
                  </button>
                </div>
              </section>

              <section className="st-card">
                <header className="st-card-head">
                  <h3>{isFr ? "Confort d’affichage" : "Display comfort"}</h3>
                </header>
                <div className="st-rows">
                  <SettingRow
                    icon="format_size"
                    title={isFr ? "Taille de lecture" : "Reading text size"}
                    hint={isFr ? "Appliquée instantanément sur les pages étudiantes." : "Applied immediately across student pages."}
                    control={
                      <div className="st-seg">
                        {(["normal", "confort", "grand"] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            className={(prefs.textSize ?? "normal") === sz ? "is-active" : ""}
                            onClick={() => setPref("textSize", sz)}
                          >
                            {sz === "normal" ? "Normal" : sz === "confort" ? "Confort" : "Grand"}
                          </button>
                        ))}
                      </div>
                    }
                  />
                  <SettingRow
                    icon="motion_photos_off"
                    title={t("settingsReducedMotion", language)}
                    hint={t("settingsReducedMotionHelp", language)}
                    control={
                      <Switch
                        checked={prefs.reduceMotion}
                        onChange={(v) => setPref("reduceMotion", v)}
                        label={t("settingsReducedMotion", language)}
                      />
                    }
                  />
                </div>
              </section>

              {account.role === "student" && (
                <section className="st-card">
                  <header className="st-card-head">
                    <h3>{isFr ? "Barre de navigation mobile" : "Mobile navigation bar"}</h3>
                    <p>{isFr ? "Le Tableau de bord reste en position 1. Choisis les 3 raccourcis affichés en premier avant le défilement horizontal." : "Dashboard stays first. Pick the 3 priority tabs shown before horizontal scrolling."}</p>
                  </header>

                  <div className="st-rows">
                    <SettingRow
                      icon="swap_horiz"
                      title={isFr ? "Ordre automatique ou manuel" : "Automatic or manual ordering"}
                      hint={isFr ? "En automatique, tes pages les plus visitées passent en premier dans la barre défilante." : "In automatic mode, your most visited pages appear first in the scrollable bar."}
                      control={
                        <div className="st-seg">
                          <button
                            type="button"
                            className={(prefs.navOrder ?? "frequent") === "frequent" ? "is-active" : ""}
                            onClick={() => setPref("navOrder", "frequent")}
                          >
                            {isFr ? "Auto" : "Auto"}
                          </button>
                          <button
                            type="button"
                            className={(prefs.navOrder ?? "frequent") === "custom" ? "is-active" : ""}
                            onClick={() => setPref("navOrder", "custom")}
                          >
                            {isFr ? "Manuel" : "Manual"}
                          </button>
                        </div>
                      }
                    />
                  </div>

                  <div className="st-dock-preview">
                    <div className="st-dock-slot is-locked">
                      <Sym>lock</Sym>
                      <span>1. {isFr ? "Accueil" : "Home"}</span>
                    </div>
                    {[0, 1, 2].map((idx) => {
                      const id = pinnedSlots[idx];
                      const opt = NAV_OPTIONS.find((o) => o.id === id);
                      return (
                        <div key={idx} className={`st-dock-slot ${opt ? "is-filled" : ""}`}>
                          <Sym>{opt ? opt.icon : "auto_awesome"}</Sym>
                          <span>{idx + 2}. {opt ? t(opt.labelKey, language) : "Auto"}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="st-chip-grid">
                    {NAV_OPTIONS.map((opt) => {
                      const selected = pinnedSlots.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`st-pick-chip ${selected ? "is-active" : ""}`}
                          onClick={() => toggleNav(opt.id)}
                        >
                          <Sym>{opt.icon}</Sym>
                          <span>{t(opt.labelKey, language)}</span>
                          {selected && <i className="st-pick-num">{pinnedSlots.indexOf(opt.id) + 2}</i>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {section === "langue" && (
            <section className="st-card">
              <header className="st-card-head">
                <h3>{isFr ? "Langue & prononciation" : "Language & audio"}</h3>
                <p>{t("settingsLanguageSaved", language)}</p>
              </header>
              <div className="st-rows">
                <SettingRow
                  icon="language"
                  title={t("settingsInterfaceLanguage", language)}
                  hint={t("settingsLanguageHelp", language)}
                  control={
                    <div className="st-seg">
                      <button type="button" className={language === "fr" ? "is-active" : ""} onClick={() => setPref("uiLang", "fr")}>
                        {t("french", language)}
                      </button>
                      <button type="button" className={language === "en" ? "is-active" : ""} onClick={() => setPref("uiLang", "en")}>
                        {t("english", language)}
                      </button>
                    </div>
                  }
                />
                <SettingRow
                  icon="speed"
                  title={isFr ? "Vitesse de prononciation" : "Speech speed"}
                  hint={isFr ? "Utilisée pour l’écoute dans le parcours de langues." : "Used for audio playback in language lessons."}
                  control={
                    <select
                      className="st-select"
                      value={String(prefs.audioRate ?? 0.95)}
                      onChange={(e) => setPref("audioRate", Number(e.target.value))}
                    >
                      <option value="0.75">{isFr ? "Lente (0.75×)" : "Slow (0.75×)"}</option>
                      <option value="0.95">{isFr ? "Normale (0.95×)" : "Normal (0.95×)"}</option>
                      <option value="1.15">{isFr ? "Rapide (1.15×)" : "Fast (1.15×)"}</option>
                    </select>
                  }
                />
                <SettingRow
                  icon="volume_up"
                  title={isFr ? "Lecture audio automatique" : "Auto-play audio"}
                  hint={isFr ? "Prononce automatiquement les nouveaux mots." : "Automatically speaks new words."}
                  control={
                    <Switch
                      checked={Boolean(prefs.autoPlayAudio)}
                      onChange={(v) => setPref("autoPlayAudio", v)}
                      label={isFr ? "Lecture audio automatique" : "Auto-play audio"}
                    />
                  }
                />
              </div>
            </section>
          )}

          {section === "notifications" && (
            <section className="st-card">
              <header className="st-card-head">
                <h3>{t("settingsNotificationsTitle", language)}</h3>
                <p>{t("settingsHintNotifications", language)}</p>
              </header>
              <div className="st-rows">
                <SettingRow
                  icon="volunteer_activism"
                  title={t("settingsHelpNotifications", language)}
                  hint={t("settingsHelpNotificationsHelp", language)}
                  control={<Switch checked={prefs.notifyHelp} onChange={(v) => setPref("notifyHelp", v)} label={t("settingsHelpNotifications", language)} />}
                />
                <SettingRow
                  icon="chat"
                  title={t("settingsMessageNotifications", language)}
                  hint={t("settingsMessageNotificationsHelp", language)}
                  control={<Switch checked={prefs.notifyMessages} onChange={(v) => setPref("notifyMessages", v)} label={t("settingsMessageNotifications", language)} />}
                />
                <SettingRow
                  icon="work_outline"
                  title={t("settingsOfferNotifications", language)}
                  hint={t("settingsOfferNotificationsHelp", language)}
                  control={<Switch checked={prefs.notifyOffers} onChange={(v) => setPref("notifyOffers", v)} label={t("settingsOfferNotifications", language)} />}
                />
                <SettingRow
                  icon="local_fire_department"
                  title={isFr ? "Rappel série Langues" : "Language streak reminder"}
                  hint={isFr ? "Te prévient pour garder ta série quotidienne." : "Reminds you to maintain your daily streak."}
                  control={<Switch checked={prefs.notifyStreak ?? true} onChange={(v) => setPref("notifyStreak", v)} label={isFr ? "Rappel série Langues" : "Language streak reminder"} />}
                />
                <SettingRow
                  icon="military_tech"
                  title={t("settingsAchievementToasts", language)}
                  hint={t("settingsProgressNotifications", language)}
                  control={<Switch checked={prefs.achievementToasts} onChange={(v) => setPref("achievementToasts", v)} label={t("settingsAchievementToasts", language)} />}
                />
              </div>
            </section>
          )}

          {section === "securite" && (
            <section className="st-card">
              <header className="st-card-head">
                <h3>{t("settingsSecurityTitle", language)}</h3>
                <p>{isFr ? "Protège ton compte en gardant un mot de passe unique et récent." : "Keep your account safe with a strong, unique password."}</p>
              </header>
              <div className="st-rows">
                <SettingRow
                  icon="verified_user"
                  title={isFr ? "Adresse de connexion" : "Sign-in email"}
                  hint={account.email}
                  control={<span className="st-pill">{roleLabel}</span>}
                />
                  <SettingRow
                    icon="key"
                    title={t("settingsResetPassword", language)}
                    hint={isFr ? "Minimum 8 caractères recommandés." : "At least 8 characters recommended."}
                    control={
                      <Btn kind={showChangePassword ? "quiet" : "secondary"} onClick={() => setShowChangePassword((prev) => !prev)}>
                        {showChangePassword ? (isFr ? "Fermer" : "Close") : (isFr ? "Modifier" : "Change")}
                      </Btn>
                    }
                  />
                </div>
                {smsVerificationBox}

              {showChangePassword && (
                <form
                  className="st-subform"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (savingPassword) return;
                    if (!currentPassword) { notify(isFr ? "Entre ton mot de passe actuel." : "Enter your current password."); return; }
                    const problem = passwordProblem(newPassword);
                    if (problem) { notify(problem); return; }
                    if (newPassword !== confirmPassword) { notify(t("settingsPasswordMismatch", language)); return; }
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
                        notify(toUserErrorMessage(error, language, "auth"));
                      })
                      .finally(() => setSavingPassword(false));
                  }}
                >
                  <div className="st-form-grid">
                    <Field label={isFr ? "Mot de passe actuel" : "Current password"}>
                      <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                    </Field>
                    <Field label={t("settingsNewPassword", language)}>
                      <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                    </Field>
                    <Field label={t("settingsConfirmPassword", language)}>
                      <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
                    </Field>
                  </div>
                  <div className="st-form-foot">
                    <Btn type="submit" kind="primary" disabled={savingPassword}>
                      {savingPassword ? (isFr ? "Enregistrement…" : "Saving…") : t("settingsSavePassword", language)}
                    </Btn>
                  </div>
                </form>
              )}
            </section>
          )}

          {section === "donnees" && (
            <>
              <section className="st-card">
                <header className="st-card-head">
                  <h3>{isFr ? "Confidentialité du profil" : "Profile privacy"}</h3>
                </header>
                <div className="st-rows">
                  <SettingRow
                    icon="person_search"
                    title={isFr ? "Apparaître dans la recherche" : "Appear in member search"}
                    hint={isFr ? "Désactive cette option pour que ton profil reste privé hors de tes échanges." : "Turn off to hide your profile from member search."}
                    control={<Switch checked={prefs.profileVisible} onChange={(v) => setPref("profileVisible", v)} label={isFr ? "Apparaître dans la recherche" : "Appear in member search"} />}
                  />
                  <SettingRow
                    icon="visibility"
                    title={t("settingsSharePresence", language)}
                    hint={t("settingsSharePresenceHelp", language)}
                    control={<Switch checked={prefs.sharePresence} onChange={(v) => setPref("sharePresence", v)} label={t("settingsSharePresence", language)} />}
                  />
                  <SettingRow
                    icon="alternate_email"
                    title={t("settingsShowEmail", language)}
                    hint={t("settingsShowEmailHelp", language)}
                    control={<Switch checked={prefs.showEmail} onChange={(v) => setPref("showEmail", v)} label={t("settingsShowEmail", language)} />}
                  />
                  <SettingRow
                    icon="call"
                    title={t("settingsShowPhone", language)}
                    hint={t("settingsShowPhoneHelp", language)}
                    control={<Switch checked={prefs.showPhone} onChange={(v) => setPref("showPhone", v)} label={t("settingsShowPhone", language)} />}
                  />
                </div>
              </section>

              <section className="st-card">
                <header className="st-card-head">
                  <h3>{t("settingsDataTitle", language)}</h3>
                  <p>{t("settingsLocalStorage", language)}</p>
                </header>
                <div className="st-rows">
                  <SettingRow
                    icon="download"
                    title={isFr ? "Exporter mes données" : "Export my data"}
                    hint={isFr ? "Copie JSON de ton profil et de tes préférences." : "JSON copy of your profile and preferences."}
                    control={<Btn kind="secondary" onClick={exportMyData}>{isFr ? "Exporter JSON" : "Export JSON"}</Btn>}
                  />
                  <SettingRow
                    icon="restart_alt"
                    title={isFr ? "Réinitialiser langues & compteurs" : "Reset local languages & counters"}
                    hint={isFr ? "Efface uniquement les leçons et fréquences locales de cet appareil." : "Clears local language progress and nav frequencies on this device."}
                    control={
                      confirmResetLang ? (
                        <div className="record-actions">
                          <Btn kind="danger" onClick={resetLocalLang}>{isFr ? "Confirmer" : "Confirm"}</Btn>
                          <Btn kind="quiet" onClick={() => setConfirmResetLang(false)}>{isFr ? "Annuler" : "Cancel"}</Btn>
                        </div>
                      ) : (
                        <Btn kind="quiet" onClick={() => setConfirmResetLang(true)}>{isFr ? "Réinitialiser" : "Reset"}</Btn>
                      )
                    }
                  />
                </div>
              </section>
            </>
          )}

          {section === "apropos" && (
            <section className="st-card st-about-card">
              <div className="st-about-head">
                <span className="st-about-logo"><SiteLogo /></span>
                <div>
                  <h2>Student World AI</h2>
                  <p>{t("settingsAboutPlatform", language)}</p>
                </div>
                <span className="st-pill">v1.1.0</span>
              </div>
              <div className="st-rows">
                <SettingRow icon="info" title={t("settingsVersion", language)} control={<strong className="tabular-nums">1.1.0</strong>} />
                <SettingRow icon="copyright" title={t("settingsCopyright", language)} control={<span>© {new Date().getFullYear()} Student World AI</span>} />
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
