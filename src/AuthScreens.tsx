import { useState } from "react";
import type { FormEvent } from "react";
import { addLog, type Role, type Shared, homePage, loadShared } from "./accounts";
import { FAMILIES, SPECIALTIES, countryNames } from "./families";
import type { PageId } from "./types";
import { SocialButtons } from "./social";
import { Btn, Field, Notice } from "./ui";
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
const ORG_TYPES = ["Entreprise", "ONG", "Université ou établissement", "Association", "Institution publique", "Autre"];
const COUNTRIES = countryNames();

export default function AuthScreen({ view, signupType, shared, setShared, ctx, setCtx, onNavigate }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [family, setFamily] = useState("");
  const [social, setSocial] = useState("");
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
      setError(error instanceof Error ? error.message : "Connexion impossible. Vérifie tes identifiants.");
    } finally {
      setBusy(false);
    }
  }

  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password !== String(f.get("confirm") ?? "")) { setError("Les deux mots de passe ne correspondent pas."); return; }
    const field = get(f, "field");
    if (signupType === "student" && !FAMILIES.includes(field)) {
      setError("Choisis une filière dans la liste, ou « Autre ».");
      return;
    }
    setBusy(true);
    try {
      const name = get(f, "name");
      const email = get(f, "email");
      await registerWithEmail(email, password);
      const profile = signupType === "student"
        ? { name, university: get(f, "university"), field, specialty: get(f, "specialty") }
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
      setError(error instanceof Error ? error.message : "Inscription impossible. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function onVerify() {
    setError(""); setBusy(true);
    try {
      const user = firebaseAuth?.currentUser;
      if (!user) throw new Error("Connecte-toi après avoir confirmé ton adresse e-mail.");
      if (!(await refreshVerifiedUser(user))) throw new Error("L’adresse n’est pas encore confirmée. Ouvre le lien reçu par e-mail.");
      const existing = shared.accounts.find((account) => account.id === user.uid || account.email === user.email);
      if (!existing) throw new Error("Le profil du compte n’a pas été trouvé.");
      await provisionAccount(existing.role === "organization" ? "organization" : "student", {});
      const loaded = await loadShared();
      const account = loaded.accounts.find((item) => item.id === user.uid);
      if (!account) throw new Error("Le profil du compte n’a pas été trouvé après vérification.");
      const next = addLog({ ...loaded, session: { accountId: user.uid, startedAt: Date.now() } }, account.email, "Adresse e-mail vérifiée");
      setShared(next);
      notifyAuthProfileReady();
      setCtx({ email: "" });
      onNavigate(homePage(account.role));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Vérification impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    try {
      const user = firebaseAuth?.currentUser;
      if (!user) throw new Error("Connecte-toi pour renvoyer le lien de confirmation.");
      await sendVerificationEmail(user);
      setCtx({ ...ctx, info: "Un nouveau lien de confirmation vient d’être envoyé." });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Impossible de renvoyer le lien.");
    }
  }

  async function onForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const email = get(new FormData(e.currentTarget), "email");
    try {
      await requestPasswordReset(email);
      setCtx({ email, info: "Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être envoyé." });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Impossible d’envoyer le lien de réinitialisation.");
    } finally {
      setBusy(false);
    }
  }

  async function onSocial(provider: string) {
    if (provider !== "Google" && provider !== "GitHub") {
      setSocial(`Le fournisseur ${provider} n’est pas encore configuré dans Firebase Authentication.`);
      return;
    }
    setSocial("");
    setBusy(true);
    try {
      const user = await loginWithProvider(provider);
      if (!user.email) throw new Error("Le fournisseur n’a pas communiqué d’adresse e-mail.");
      if (!user.emailVerified) {
        setCtx({ email: user.email });
        onNavigate("verification-email");
        return;
      }
      const name = user.displayName || user.email.split("@")[0] || "Étudiant";
      await provisionAccount(signupType, { name, ...(signupType === "organization" ? { organization: name } : {}) });
      const loaded = await loadShared();
      const account = loaded.accounts.find((item) => item.id === user.uid);
      if (!account) throw new Error("Firebase n’a pas créé le profil du compte.");
      const next = addLog({ ...loaded, session: { accountId: user.uid, startedAt: Date.now() } }, account.email, "Connexion sociale");
      setShared(next);
      notifyAuthProfileReady();
      onNavigate(homePage(account.role));
    } catch (error) {
      setError(error instanceof Error ? error.message : `Connexion ${provider} impossible.`);
    } finally {
      setBusy(false);
    }
  }

  const socialBlock = (verb: string) => (<>
    <SocialButtons verb={verb} onPick={(provider) => { void onSocial(provider); }} />
    {social && <Notice kind="warning">{social}</Notice>}
    <p className="sep-line"><span>ou avec une adresse e-mail</span></p>
  </>);
  const info = ctx.info ? <Notice>{ctx.info}</Notice> : null;
  const err = error ? <p className="form-error" role="alert">{error}</p> : null;

  return (
    <main className="welcome-screen">
      <section className="welcome-art" aria-label="Student World AI">
        <a className="brand brand-light" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}>
          <span className="brand-mark"><span aria-hidden="true">✳</span></span><span>Student World AI</span>
        </a>
        <div className="welcome-copy">
          <p className="eyebrow eyebrow-light">Étudier · entreprendre · s’entraider</p>
          <h1>{view === "inscription" ? "Choisis ton espace." : "Ton prochain chapitre commence ici."}</h1>
          <p>Un espace pour suivre tes candidatures, découvrir les bonnes opportunités et avancer avec d’autres étudiants et organisations.</p>
        </div>
        <div className="welcome-orbit" aria-hidden="true"><span className="orbit-center">SW</span><span className="orbit-node node-one">Bourses</span><span className="orbit-node node-two">Études</span><span className="orbit-node node-three">Entraide</span></div>
        <p className="welcome-footnote">Ouvert aux étudiants et aux organisations de tous les pays.</p>
      </section>
      <section className="welcome-form-wrap">
        <div className="welcome-form">
          {view === "connexion" && (<>
            <p className="eyebrow">Connexion</p><h2>Content de te revoir.</h2>
            <p className="muted">Entre ton adresse e-mail et ton mot de passe. Tu seras dirigé vers ton espace.</p>
            {info}
            {socialBlock("Continuer avec")}
            <form className="form-stack" onSubmit={onLogin}>
              <Field label="Adresse e-mail"><input name="email" type="email" autoComplete="email" required defaultValue={ctx.email} /></Field>
              <Field label="Mot de passe"><input name="password" type="password" autoComplete="current-password" required /></Field>
              {err}
              <Btn type="submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("mot-de-passe-oublie")}>Mot de passe oublié ?</button><button type="button" className="text-button" onClick={() => onNavigate("inscription")}>Créer un compte</button></p>
          </>)}

          {view === "inscription" && (<>
            <p className="eyebrow">Inscription</p><h2>Crée ton compte</h2>
            {socialBlock("S’inscrire avec")}
            <div className="seg" role="tablist" aria-label="Type de compte">
              <button type="button" role="tab" aria-selected={signupType === "student"} className={signupType === "student" ? "on" : ""} onClick={() => onNavigate("inscription", "etudiant")}>Je suis étudiant</button>
              <button type="button" role="tab" aria-selected={signupType === "organization"} className={signupType === "organization" ? "on" : ""} onClick={() => onNavigate("inscription", "organisation")}>Je représente une organisation</button>
            </div>
            <form className="form-stack" onSubmit={onSignup} key={signupType}>
              {signupType === "student" ? (<>
                <Field label="Nom complet"><input name="name" autoComplete="name" required maxLength={100} /></Field>
                <Field label="Adresse e-mail"><input name="email" type="email" autoComplete="email" required /></Field>
                <Field label="Université ou école"><input name="university" required maxLength={120} /></Field>
                <Field label="Filière (tape pour rechercher)">
                  <input name="field" list="families" required placeholder="Ex. Droit, informatique, santé…" onChange={(e) => setFamily(e.target.value)} />
                  <datalist id="families">{FAMILIES.map((f) => <option key={f} value={f} />)}</datalist>
                </Field>
                <Field label="Spécialité ou filière précise (facultatif)">
                  <input name="specialty" list="specialties" maxLength={120} />
                  <datalist id="specialties">{(SPECIALTIES[family] ?? []).map((s) => <option key={s} value={s} />)}</datalist>
                </Field>
              </>) : (<>
                <Field label="Nom de l’organisation"><input name="name" required maxLength={120} /></Field>
                <Field label="Type d’organisation"><select name="orgType" required defaultValue=""><option value="" disabled>Choisir</option>{ORG_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                <Field label="Pays"><input name="country" list="countries" required /><datalist id="countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
                <Field label="Adresse e-mail professionnelle"><input name="email" type="email" autoComplete="email" required /></Field>
                <Field label="Site web officiel"><input name="website" type="url" placeholder="https://" required /></Field>
                <Field label="Personne à contacter"><input name="contact" required maxLength={100} /></Field>
                <Field label="Présentation"><textarea name="description" rows={3} required maxLength={600} /></Field>
                <Notice>Ton organisation sera vérifiée avant de pouvoir publier des offres.</Notice>
              </>)}
              <Field label="Mot de passe"><input name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
              <Field label="Confirmer le mot de passe"><input name="confirm" type="password" autoComplete="new-password" required minLength={8} /></Field>
              <p className="muted small">8 caractères minimum, avec des lettres et des chiffres.</p>
              {err}
              <Btn type="submit" disabled={busy}>{busy ? "Création…" : "Créer mon compte"}</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>J’ai déjà un compte</button></p>
          </>)}

          {view === "verification-email" && (<>
            <p className="eyebrow">Vérification</p><h2>Confirme ton adresse e-mail</h2>
            <p className="muted">Ouvre le lien de confirmation envoyé à {ctx.email || "ton adresse e-mail"}, puis reviens ici.</p>
            {ctx.info && <Notice>{ctx.info}</Notice>}
            {err}
            <div className="form-stack">
              <Btn type="button" onClick={() => { void onVerify(); }} disabled={busy}>{busy ? "Vérification…" : "J’ai confirmé mon adresse"}</Btn>
              <Btn type="button" kind="secondary" onClick={() => { void resend(); }}>Renvoyer le lien</Btn>
            </div>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>Retour à la connexion</button></p>
          </>)}

          {view === "mot-de-passe-oublie" && (<>
            <p className="eyebrow">Mot de passe oublié</p><h2>Réinitialiser ton mot de passe</h2>
            <p className="muted">Saisis l’adresse e-mail de ton compte.</p>
            <form className="form-stack" onSubmit={onForgot}>
              <Field label="Adresse e-mail"><input name="email" type="email" required /></Field>
              <Btn type="submit" disabled={busy}>{busy ? "Envoi…" : "Envoyer le lien"}</Btn>
            </form>
            {ctx.info && <Notice>{ctx.info}</Notice>}
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>Retour à la connexion</button></p>
          </>)}

          {view === "reinitialisation" && (<>
            <p className="eyebrow">Réinitialisation</p><h2>Choisis un nouveau mot de passe</h2>
            {info}
            <p className="muted">Le lien Firebase reçu par e-mail permet de choisir ton nouveau mot de passe. Après confirmation, retourne à la connexion.</p>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>Retour à la connexion</button></p>
          </>)}

          <div className="local-data-note">
            <span aria-hidden="true">◉</span>
            <span>Authentification Firebase : mot de passe et liens de confirmation gérés par Firebase Authentication.</span>
          </div>
        </div>
      </section>
    </main>
  );
}
