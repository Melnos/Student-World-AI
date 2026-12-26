import { useState } from "react";
import type { FormEvent } from "react";
import { addLog, passwordProblem, type Role, type Shared, homePage, loadShared } from "./accounts";
import { FAMILIES, SPECIALTIES, countryNames } from "./families";
import type { PageId } from "./types";
import { SocialButtons } from "./social";
import { Btn, Field, Notice, SiteLogo, Sym } from "./ui";
import {
  loginWithEmail,
  loginWithProvider,
  notifyAuthProfileReady,
  provisionAccount,
  refreshVerifiedUser,
  requestPasswordReset,
  registerWithEmail,
  sendVerificationEmail,
} from "./firebaseAuth";
import { firebaseAuth } from "./firebase";
import { migrateAppData } from "./storage";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

export type AuthView = "connexion" | "inscription" | "mot-de-passe-oublie" | "reinitialisation" | "verification-email";
export type AuthCtx = { email: string; verifyCode?: string | undefined; resetCode?: string | undefined; info?: string | undefined };
type Props = {
  view: AuthView;
  signupType: "student" | "organization";
  shared: Shared;
  setShared: (s: Shared) => void;
  ctx: AuthCtx;
  setCtx: (c: AuthCtx) => void;
  onNavigate: (page: PageId, contextId?: string) => void;
};
const ORG_TYPES = ["Entreprise", "ONG", "Université ou établissement", "Association", "Institution publique", "Autre"] as const;
const SPECIALTY_OPTIONS = Object.values(SPECIALTIES).flat();
const ORG_TYPE_KEYS: Record<(typeof ORG_TYPES)[number], string> = {
  Entreprise: "authOrgTypeCompany",
  ONG: "authOrgTypeNgo",
  "Université ou établissement": "authOrgTypeUniversity",
  Association: "authOrgTypeAssociation",
  "Institution publique": "authOrgTypePublicInstitution",
  Autre: "authOrgTypeOther",
};
export default function AuthScreen({ view, signupType, shared, setShared, ctx, setCtx, onNavigate }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [family, setFamily] = useState("");
  const [social, setSocial] = useState("");
  const { language, setLanguage } = useLanguage();
  const tr = (key: string) => t(key, language);
  const countries = countryNames(language);
  const familyValue = (value: string) => {
    const index = FAMILIES.findIndex((field, optionIndex) =>
      field === value ||
      t(`authFieldOption${optionIndex}`, language) === value ||
      t(`authFieldOption${optionIndex}`, language === "en" ? "fr" : "en") === value,
    );
    return index < 0 ? undefined : FAMILIES[index];
  };
  const specialtyValue = (value: string) => {
    const index = SPECIALTY_OPTIONS.findIndex((specialty, optionIndex) =>
      specialty === value ||
      t(`authSpecialtyOption${optionIndex}`, language) === value ||
      t(`authSpecialtyOption${optionIndex}`, language === "en" ? "fr" : "en") === value,
    );
    return index < 0 ? value : SPECIALTY_OPTIONS[index] ?? value;
  };
  const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

  async function onLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const user = await loginWithEmail(get(f, "email"), String(f.get("password") ?? ""));
      if (!user.emailVerified) {
        setCtx({ email: user.email ?? get(f, "email") });
        onNavigate("verification-email");
        return;
      }
      await provisionAccount("student", { name: user.displayName || user.email?.split("@")[0] || "Étudiant" });
      let loaded = await loadShared();
      let account = loaded.accounts.find((item) => item.id === user.uid || item.email === user.email);
      if (!account) {
        loaded = await loadShared();
        account = loaded.accounts.find((item) => item.id === user.uid);
      }
      if (!account) throw new Error("Le profil de ce compte n’a pas été trouvé. Vérifie le déploiement des fonctions Firebase.");
      const token = await user.getIdTokenResult(true);
      const roleClaim = token.claims.role;
      if (roleClaim !== "student" && roleClaim !== "organization" && roleClaim !== "admin" && roleClaim !== "superadmin") {
        throw new Error("Le rôle sécurisé de ce compte n’est pas défini. Contacte le super administrateur.");
      }
      const role: Role = roleClaim;
      const signedIn = { ...account, id: user.uid, email: user.email ?? account.email, emailVerified: true,
        role };
      const next = addLog({
        ...loaded,
        accounts: loaded.accounts.map((item) => item.id === account.id ? signedIn : item),
        session: { accountId: user.uid, startedAt: Date.now() },
      }, signedIn.email, "Connexion");
      setCtx({ email: "" });
      setShared(next);
      notifyAuthProfileReady();
      onNavigate(homePage(signedIn.role));
    } catch (error) {
      let message = tr("authLoginFailed");
      if (error instanceof Error) {
        if (error.message.includes("auth/invalid-credential") || error.message.includes("auth/wrong-password") || error.message.includes("auth/user-not-found")) {
          message = tr("authInvalidCredentials");
        } else if (error.message.includes("auth/too-many-requests")) {
          message = tr("authTooManyRequests");
        } else {
          message = error.message;
        }
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    const problem = passwordProblem(password);
    if (problem) { setError(problem); return; }
    if (password !== String(f.get("confirm") ?? "")) { setError(tr("authPasswordMismatch")); return; }
    const field = familyValue(get(f, "field"));
    if (signupType === "student" && !field) {
      setError(tr("authChooseField"));
      return;
    }
    const selectedField = field ?? "";
    const selectedSpecialty = specialtyValue(get(f, "specialty"));
    setBusy(true);
    try {
      const name = get(f, "name");
      const email = get(f, "email");
      await registerWithEmail(email, password);
      const profile = signupType === "student"
        ? { name, university: get(f, "university"), field: selectedField, specialty: selectedSpecialty }
        : { name, organization: name, orgType: get(f, "orgType"), country: get(f, "country"), website: get(f, "website"), contact: get(f, "contact"), description: get(f, "description") };
      const provisioned = await provisionAccount(signupType, profile);
      let migrationInfo = "";
      if (signupType === "student" && provisioned.previousAccountId) {
        migrationInfo = migrateAppData(provisioned.previousAccountId, firebaseAuth?.currentUser?.uid ?? "");
      }
      setShared(await loadShared());
      notifyAuthProfileReady();
      setCtx({ email, ...(migrationInfo ? { info: migrationInfo } : {}) });
      onNavigate("verification-email");
    } catch (error) {
      let message = tr("authSignupFailed");
      if (error instanceof Error) {
        if (error.message.includes("auth/email-already-in-use")) {
          message = language === "fr" ? "Cette adresse e-mail est déjà utilisée." : "This email address is already in use.";
        } else if (error.message.includes("auth/weak-password")) {
          message = language === "fr" ? "Le mot de passe choisi est trop faible." : "The chosen password is too weak.";
        } else if (error.message.includes("auth/invalid-email")) {
          message = language === "fr" ? "Adresse e-mail invalide." : "Invalid email address.";
        } else {
          message = error.message;
        }
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function onVerify() {
    setError(""); setBusy(true);
    try {
      const user = firebaseAuth?.currentUser;
      if (!user) throw new Error(tr("authLoginAfterVerify"));
      if (!(await refreshVerifiedUser(user))) throw new Error(tr("authEmailNotVerified"));
      const existing = shared.accounts.find((account) => account.id === user.uid || account.email === user.email);
      if (!existing) throw new Error(tr("authProfileMissing"));
      await provisionAccount(existing.role === "organization" ? "organization" : "student", {});
      await user.getIdTokenResult(true);
      const loaded = await loadShared();
      const account = loaded.accounts.find((item) => item.id === user.uid);
      if (!account) throw new Error(tr("authProfileMissingAfterVerify"));
      const next = addLog({ ...loaded, session: { accountId: user.uid, startedAt: Date.now() } }, account.email, "Adresse e-mail vérifiée");
      setShared(next);
      notifyAuthProfileReady();
      setCtx({ email: "" });
      onNavigate(homePage(account.role));
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("authVerificationFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    try {
      const user = firebaseAuth?.currentUser;
      if (!user) throw new Error(tr("authLoginToResend"));
      await sendVerificationEmail(user);
      setCtx({ ...ctx, info: tr("authVerificationResent") });
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("authResendFailed"));
    }
  }

  async function onForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const email = get(new FormData(e.currentTarget), "email");
    try {
      await requestPasswordReset(email);
      setCtx({ email, info: tr("authResetEmailSent") });
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("authResetSendFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function onSocial(provider: string) {
    if (provider !== "Google" && provider !== "GitHub") {
      setSocial(tr("authProviderNotConfigured").replace("{provider}", provider));
      return;
    }
    setError("");
    setSocial("");
    setBusy(true);
    try {
      const user = await loginWithProvider(provider);
      if (!user.email) throw new Error(tr("authProviderEmailMissing"));
      if (!user.emailVerified) {
        setCtx({ email: user.email });
        onNavigate("verification-email");
        return;
      }
      const name = user.displayName || user.email.split("@")[0] || "Étudiant";
      const effectiveRole = view === "inscription" ? signupType : "student";
      await provisionAccount(effectiveRole, { name, ...(effectiveRole === "organization" ? { organization: name } : {}) });
      const loaded = await loadShared();
      const account = loaded.accounts.find((item) => item.id === user.uid);
      if (!account) throw new Error(tr("authProfileProvisionFailed"));
      const next = addLog({ ...loaded, session: { accountId: user.uid, startedAt: Date.now() } }, account.email, "Connexion sociale");
      setShared(next);
      notifyAuthProfileReady();
      onNavigate(homePage(account.role));
    } catch (error) {
      let message = tr("authProviderLoginFailed").replace("{provider}", provider);
      if (error instanceof Error) {
        const host = window.location.hostname;
        if (error.message.includes("auth/unauthorized-domain")) {
          message = language === "fr"
            ? `Ce domaine (${host}) n’est pas autorisé dans Firebase. Ajoute-le dans Firebase Console → Authentication → Settings → Domaines autorisés.`
            : `This domain (${host}) is not authorized in Firebase. Add it under Firebase Console → Authentication → Settings → Authorized domains.`;
        } else if (error.message.includes("auth/popup-blocked")) {
          message = language === "fr"
            ? "La fenêtre de connexion a été bloquée par le navigateur. Autorise les fenêtres pop-up pour ce site puis réessaie."
            : "The sign-in popup was blocked by your browser. Allow popups for this site and try again.";
        } else if (error.message.includes("auth/popup-closed-by-user") || error.message.includes("auth/cancelled-popup-request")) {
          message = language === "fr"
            ? "La fenêtre de connexion a été fermée avant la fin."
            : "The sign-in window was closed before completing.";
        } else if (error.message.includes("auth/account-exists-with-different-credential")) {
          message = language === "fr"
            ? "Un compte existe déjà avec cette adresse e-mail via une autre méthode de connexion."
            : "An account already exists with this email using a different sign-in method.";
        } else if (error.message.includes("auth/operation-not-allowed")) {
          message = language === "fr"
            ? `La connexion avec ${provider} n’est pas activée dans Firebase Console → Authentication → Sign-in method.`
            : `${provider} sign-in is not enabled in Firebase Console → Authentication → Sign-in method.`;
        } else {
          message = error.message;
        }
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  const socialBlock = (verb: string) => (<>
    <SocialButtons verb={verb} onPick={(provider) => { void onSocial(provider); }} />
    {social && <Notice kind="warning">{social}</Notice>}
    <p className="sep-line"><span>{tr("authOrEmail")}</span></p>
  </>);
  const info = ctx.info ? <Notice>{ctx.info}</Notice> : null;
  const err = error ? <p className="form-error" role="alert">{error}</p> : null;

  return (
    <main className="welcome-screen">
      <section className="welcome-art" aria-label="Student World AI">
        <a className="brand brand-light" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}>
          <span className="brand-mark"><SiteLogo /></span><span>Student World AI</span>
        </a>
        <div className="welcome-copy">
          <p className="eyebrow eyebrow-light">{tr("authTagline")}</p>
          <h1>{view === "inscription" ? tr("authHeroSignup") : tr("authHeroDefault")}</h1>
          <p>{tr("authHeroDescription")}</p>
        </div>
        <div className="welcome-orbit" aria-hidden="true"><span className="orbit-center">SW</span><span className="orbit-node node-one">{tr("authScholarships")}</span><span className="orbit-node node-two">{tr("authStudies")}</span><span className="orbit-node node-three">{tr("authPeerSupport")}</span></div>
        <p className="welcome-footnote">{tr("authFootnote")}</p>
      </section>
      <section className="welcome-form-wrap">
        <div className="welcome-form">
          <div className="lp-language-switch" role="group" aria-label={tr("selectLanguage")}>
            <button type="button" className={language === "en" ? "on" : ""} aria-label={tr("english")} aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
            <button type="button" className={language === "fr" ? "on" : ""} aria-label={tr("french")} aria-pressed={language === "fr"} onClick={() => setLanguage("fr")}>FR</button>
          </div>
          {view === "connexion" && (<>
            <p className="eyebrow">{tr("authLoginTitle")}</p><h2>{tr("authWelcomeBack")}</h2>
            <p className="muted">{tr("authLoginDescription")}</p>
            {info}
            {socialBlock(tr("authContinueWith"))}
            <form className="form-stack" onSubmit={onLogin}>
              <Field label={tr("authEmail")}><input name="email" type="email" autoComplete="email" required defaultValue={ctx.email} /></Field>
              <Field label={tr("authPassword")}><input name="password" type="password" autoComplete="current-password" required /></Field>
              {err}
              <Btn type="submit" disabled={busy}>{busy ? tr("authLoggingIn") : tr("authLoginButton")}</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("mot-de-passe-oublie")}>{tr("authForgotPassword")}</button><button type="button" className="text-button" onClick={() => onNavigate("inscription")}>{tr("authCreateAccount")}</button></p>
          </>)}

          {view === "inscription" && (<>
            <p className="eyebrow">{tr("authSignupTitle")}</p><h2>{tr("authCreateAccount")}</h2>
            {socialBlock(tr("authSignupWith"))}
            <div className="seg" role="tablist" aria-label={tr("authAccountType")}>
              <button type="button" role="tab" aria-selected={signupType === "student"} className={signupType === "student" ? "on" : ""} onClick={() => onNavigate("inscription", "etudiant")}>{tr("authStudentTab")}</button>
              <button type="button" role="tab" aria-selected={signupType === "organization"} className={signupType === "organization" ? "on" : ""} onClick={() => onNavigate("inscription", "organisation")}>{tr("authOrganizationTab")}</button>
            </div>
            <form className="form-stack" onSubmit={onSignup} key={signupType}>
              {signupType === "student" ? (<>
                <Field label={tr("authFullName")}><input name="name" autoComplete="name" required maxLength={100} /></Field>
                <Field label={tr("authEmail")}><input name="email" type="email" autoComplete="email" required /></Field>
                <Field label={tr("authUniversity")}><input name="university" required maxLength={120} /></Field>
                <Field label={tr("authFieldSearch")}>
                  <input name="field" list="families" required placeholder={tr("authFieldPlaceholder")} onChange={(e) => setFamily(familyValue(e.target.value) ?? e.target.value)} />
                  <datalist id="families">{FAMILIES.map((field, index) => <option key={field} value={tr(`authFieldOption${index}`)} />)}</datalist>
                </Field>
                <Field label={tr("authSpecialtyOptional")}>
                  <input name="specialty" list="specialties" maxLength={120} />
                  <datalist id="specialties">{(SPECIALTIES[family] ?? []).map((specialty) => {
                    const idx = SPECIALTY_OPTIONS.indexOf(specialty);
                    return <option key={specialty} value={idx >= 0 ? tr(`authSpecialtyOption${idx}`) : specialty} />;
                  })}</datalist>
                </Field>
              </>) : (<>
                <Field label={tr("authOrganizationName")}><input name="name" required maxLength={120} /></Field>
                <Field label={tr("authOrganizationType")}><select name="orgType" required defaultValue=""><option value="" disabled>{tr("authChoose")}</option>{ORG_TYPES.map((type) => <option key={type} value={type}>{tr(ORG_TYPE_KEYS[type])}</option>)}</select></Field>
                <Field label={tr("authCountry")}><input name="country" list="countries" required /><datalist id="countries">{countries.map((country) => <option key={country} value={country} />)}</datalist></Field>
                <Field label={tr("authWorkEmail")}><input name="email" type="email" autoComplete="email" required /></Field>
                <Field label={tr("authWebsite")}><input name="website" type="url" placeholder="https://" required /></Field>
                <Field label={tr("authContactPerson")}><input name="contact" required maxLength={100} /></Field>
                <Field label={tr("authOrganizationDescription")}><textarea name="description" rows={3} required maxLength={600} /></Field>
                <Notice>{tr("authOrganizationReview")}</Notice>
              </>)}
              <Field label={tr("authPassword")}><input name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
              <Field label={tr("authConfirmPassword")}><input name="confirm" type="password" autoComplete="new-password" required minLength={8} /></Field>
              <p className="muted small">{tr("authPasswordRequirements")}</p>
              {err}
              <Btn type="submit" disabled={busy}>{busy ? tr("authCreatingAccount") : tr("authCreateAccount")}</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>{tr("authAlreadyHaveAccount")}</button></p>
          </>)}

          {view === "verification-email" && (<>
            <p className="eyebrow">{tr("authVerificationTitle")}</p><h2>{tr("authConfirmEmail")}</h2>
            <p className="muted">{tr("authVerificationInstructions").replace("{email}", ctx.email || tr("authYourEmail"))}</p>
            {ctx.info && <Notice>{ctx.info}</Notice>}
            {err}
            <div className="form-stack">
              <Btn type="button" onClick={() => { void onVerify(); }} disabled={busy}>{busy ? tr("authVerifying") : tr("authConfirmedEmail")}</Btn>
              <Btn type="button" kind="secondary" onClick={() => { void resend(); }}>{tr("authResendLink")}</Btn>
            </div>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>{tr("authBackToLogin")}</button></p>
          </>)}

          {view === "mot-de-passe-oublie" && (<>
            <p className="eyebrow">{tr("authForgotPassword")}</p><h2>{tr("authResetPassword")}</h2>
            <p className="muted">{tr("authEnterAccountEmail")}</p>
            <form className="form-stack" onSubmit={onForgot}>
              <Field label={tr("authEmail")}><input name="email" type="email" required /></Field>
              {err}
              <Btn type="submit" disabled={busy}>{busy ? tr("authSending") : tr("authSendLink")}</Btn>
            </form>
            {ctx.info && <Notice>{ctx.info}</Notice>}
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>{tr("authBackToLogin")}</button></p>
          </>)}

          {view === "reinitialisation" && (<>
            <p className="eyebrow">{tr("authResetTitle")}</p><h2>{tr("authChooseNewPassword")}</h2>
            {info}
            <p className="muted">{tr("authResetInstructions")}</p>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>{tr("authBackToLogin")}</button></p>
          </>)}

          <div className="local-data-note">
            <Sym>info</Sym>
            <span>{tr("authFirebaseNote")}</span>
          </div>
        </div>
      </section>
    </main>
  );
}
