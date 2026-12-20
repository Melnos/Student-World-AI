import { useState } from "react";
import type { FormEvent } from "react";
import { type Shared, homePage, login, registerAccount, requestReset, resetPassword, verifyEmail, type Account } from "./accounts";
import { FAMILIES, SPECIALTIES, countryNames } from "./families";
import type { PageId } from "./types";
import { SocialButtons } from "./social";
import { Btn, Field, Notice } from "./ui";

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
    const r = await login(shared, get(f, "email"), String(f.get("password") ?? ""));
    setBusy(false);
    if (r.needsVerification && r.account) { setCtx({ email: r.account.email, verifyCode: r.account.verifyCode }); onNavigate("verification-email"); return; }
    if (r.error || !r.account) { setError(r.error ?? "Connexion impossible."); return; }
    setCtx({ email: "" });
    setShared(r.shared);
    onNavigate(homePage(r.account.role));
  }

  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password !== String(f.get("confirm") ?? "")) { setError("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    let r;
    if (signupType === "student") {
      const field = get(f, "field");
      if (!FAMILIES.includes(field)) { setBusy(false); setError("Choisis une filière dans la liste, ou « Autre »."); return; }
      r = await registerAccount(shared, { type: "student", name: get(f, "name"), email: get(f, "email"), password, university: get(f, "university"), field, specialty: get(f, "specialty") });
    } else {
      r = await registerAccount(shared, { type: "organization", name: get(f, "name"), email: get(f, "email"), password, orgType: get(f, "orgType"), country: get(f, "country"), website: get(f, "website"), contact: get(f, "contact"), description: get(f, "description") });
    }
    setBusy(false);
    if (r.error || !r.account) { setError(r.error ?? "Inscription impossible."); return; }
    setShared(r.shared);
    setCtx({ email: r.account.email, verifyCode: r.account.verifyCode });
    onNavigate("verification-email");
  }

  function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget);
    const r = verifyEmail(shared, get(f, "email"), get(f, "code"));
    if (r.error) { setError(r.error); return; }
    setShared(r.shared);
    setCtx({ email: get(f, "email"), info: "Adresse confirmée. Tu peux maintenant te connecter." });
    onNavigate("connexion");
  }

  function resend() {
    const account = shared.accounts.find((a) => a.email === ctx.email.trim().toLowerCase());
    if (!account) return;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setShared({ ...shared, accounts: shared.accounts.map((a: Account) => (a.id === account.id ? { ...a, verifyCode: code } : a)) });
    setCtx({ ...ctx, verifyCode: code });
  }

  function onForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const email = get(new FormData(e.currentTarget), "email");
    const r = requestReset(shared, email);
    setShared(r.shared);
    setCtx({ email, resetCode: r.code, info: "Si ce compte existe, un code de réinitialisation a été généré." });
    onNavigate("reinitialisation");
  }

  async function onReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget);
    if (String(f.get("password") ?? "") !== String(f.get("confirm") ?? "")) { setError("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    const r = await resetPassword(shared, get(f, "email"), get(f, "code"), String(f.get("password") ?? ""));
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    setShared(r.shared);
    setCtx({ email: get(f, "email"), info: "Mot de passe modifié. Connecte-toi avec le nouveau." });
    onNavigate("connexion");
  }

  const onSocial = (provider: string) => setSocial(`La connexion avec ${provider} sera disponible dès que le service d’authentification sera connecté (voir le README). En attendant, utilise ton adresse e-mail.`);
  const socialBlock = (verb: string) => (<>
    <SocialButtons verb={verb} onPick={onSocial} />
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
            <p className="muted">Saisis le code à 6 chiffres de confirmation.</p>
            {ctx.verifyCode && <div className="demo-code"><strong>Mode démonstration</strong><span>Aucun e-mail n’est envoyé. Ton code : <b>{ctx.verifyCode}</b></span></div>}
            <form className="form-stack" onSubmit={onVerify}>
              <Field label="Adresse e-mail"><input name="email" type="email" required defaultValue={ctx.email} /></Field>
              <Field label="Code de confirmation"><input name="code" inputMode="numeric" required maxLength={6} /></Field>
              {err}
              <Btn type="submit">Confirmer</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={resend}>Renvoyer un code</button><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>Retour à la connexion</button></p>
          </>)}

          {view === "mot-de-passe-oublie" && (<>
            <p className="eyebrow">Mot de passe oublié</p><h2>Réinitialiser ton mot de passe</h2>
            <p className="muted">Saisis l’adresse e-mail de ton compte.</p>
            <form className="form-stack" onSubmit={onForgot}>
              <Field label="Adresse e-mail"><input name="email" type="email" required /></Field>
              <Btn type="submit">Envoyer le code</Btn>
            </form>
            <p className="auth-links"><button type="button" className="text-button" onClick={() => onNavigate("connexion")}>Retour à la connexion</button></p>
          </>)}

          {view === "reinitialisation" && (<>
            <p className="eyebrow">Réinitialisation</p><h2>Choisis un nouveau mot de passe</h2>
            {info}
            {ctx.resetCode && <div className="demo-code"><strong>Mode démonstration</strong><span>Aucun e-mail n’est envoyé. Ton code : <b>{ctx.resetCode}</b></span></div>}
            <form className="form-stack" onSubmit={onReset}>
              <Field label="Adresse e-mail"><input name="email" type="email" required defaultValue={ctx.email} /></Field>
              <Field label="Code reçu"><input name="code" inputMode="numeric" required maxLength={6} /></Field>
              <Field label="Nouveau mot de passe"><input name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
              <Field label="Confirmer le mot de passe"><input name="confirm" type="password" autoComplete="new-password" required minLength={8} /></Field>
              {err}
              <Btn type="submit" disabled={busy}>Modifier le mot de passe</Btn>
            </form>
          </>)}

          <div className="local-data-note">
            <span aria-hidden="true">◉</span>
            <span>Version locale de démonstration : les comptes restent sur cet appareil. La vraie sécurité (rôles, sessions, e-mails) sera assurée par le service de comptes côté serveur.</span>
          </div>
        </div>
      </section>
    </main>
  );
}
