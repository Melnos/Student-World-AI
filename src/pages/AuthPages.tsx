import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { AuthError, authService, emailPattern, homeFor, passwordProblem } from "../auth";
import type { Session, SignupRole } from "../auth";
import FieldPicker from "../components/FieldPicker";
import type { FieldValue } from "../components/FieldPicker";
import type { OrganizationProfile, PageId, StudentProfile } from "../types";

type Nav = (page: PageId, contextId?: string) => void;

const AUTH_PHOTOS = [
  "https://images.pexels.com/photos/7972647/pexels-photo-7972647.jpeg?auto=compress&cs=tinysrgb&w=1200",
  "https://images.pexels.com/photos/7973041/pexels-photo-7973041.jpeg?auto=compress&cs=tinysrgb&w=1200",
  "https://images.pexels.com/photos/6208711/pexels-photo-6208711.jpeg?auto=compress&cs=tinysrgb&w=1200",
  "https://images.pexels.com/photos/6209555/pexels-photo-6209555.jpeg?auto=compress&cs=tinysrgb&w=1200",
];
// Une photo par visite : choisie une fois, jamais changée pendant la consultation.
const visitPhoto = AUTH_PHOTOS[Math.floor(Math.random() * AUTH_PHOTOS.length)] ?? "";

function Glyph({ name }: { name: string }) {
  return <span className="glyph material-symbols-outlined" aria-hidden="true">{name}</span>;
}

function AuthFrame({ eyebrow, title, intro, onNavigate, children, wide = false }: { eyebrow: string; title: string; intro: string; onNavigate: Nav; children: ReactNode; wide?: boolean }) {
  return (
    <main className="auth-screen">
      <aside className="auth-art" style={{ backgroundImage: `linear-gradient(160deg, rgb(9 28 61 / 92%), rgb(14 59 110 / 78%)), url(${visitPhoto})` }}>
        <a className="brand brand-light" href="#/accueil" onClick={(e) => { e.preventDefault(); onNavigate("accueil"); }}>
          <span className="brand-mark"><Glyph name="auto_awesome" /></span><span>Student World AI</span>
        </a>
        <div className="auth-art-copy">
          <p className="eyebrow eyebrow-light">Étudier · entreprendre · s’entraider</p>
          <h2>Un seul espace pour tout ton parcours étudiant.</h2>
          <ul>
            <li><Glyph name="school" />Bourses, stages, emplois, formations et concours</li>
            <li><Glyph name="event" />Candidatures et échéances suivies au même endroit</li>
            <li><Glyph name="groups" />Entraide et groupes d’étude, toutes filières</li>
          </ul>
        </div>
        <small>Conçu pour le Bénin et l’Afrique francophone.</small>
      </aside>
      <section className="auth-panel">
        <div className={`auth-card${wide ? " auth-card-wide" : ""}`}>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="muted">{intro}</p>
          {authService.mode === "local-demo" && (
            <div className="notice notice-warning" role="note"><Glyph name="warning" /><span><strong>Mode démonstration locale.</strong> Aucun serveur de comptes n’est connecté : ces comptes restent dans ce navigateur et ne sont pas sécurisés. Ne saisis pas de mot de passe que tu utilises ailleurs.</span></div>
          )}
          {children}
        </div>
      </section>
    </main>
  );
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true); setError("");
    try { await task(); } catch (e) { setError(e instanceof AuthError ? e.message : "Une erreur est survenue. Réessaie dans un instant."); } finally { setBusy(false); }
  }
  return { busy, error, setError, run };
}

function PasswordInput({ name, label, autoComplete, hint }: { name: string; label: string; autoComplete: string; hint?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="password-wrap">
        <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} required />
        <button type="button" className="icon-button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible} onClick={() => setVisible(!visible)}><Glyph name={visible ? "visibility_off" : "visibility"} /></button>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export function LoginPage({ onNavigate, onSession }: { onNavigate: Nav; onSession: (session: Session) => void }) {
  const { busy, error, setError, run } = useSubmit();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = text(form, "email"), password = String(form.get("password") ?? "");
    if (!emailPattern.test(email)) return setError("Saisis une adresse e-mail valide.");
    void run(async () => { onSession(await authService.login(email, password)); });
  }
  return (
    <AuthFrame eyebrow="Connexion" title="Content de te revoir." intro="Connecte-toi : tu seras dirigé vers l’espace qui correspond à ton compte." onNavigate={onNavigate}>
      <form className="form-stack" onSubmit={submit} noValidate>
        <label className="field"><span>Adresse e-mail</span><input name="email" type="email" autoComplete="email" required autoFocus placeholder="toi@exemple.com" /></label>
        <PasswordInput name="password" label="Mot de passe" autoComplete="current-password" />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Connexion en cours…" : "Se connecter"}</button>
        <button type="button" className="text-button" onClick={() => onNavigate("mot-de-passe-oublie")}>Mot de passe oublié ?</button>
      </form>

      <div className="social-divider"><span>Ou continuer avec</span></div>
      <div className="social-buttons">
        <button type="button" className="button button-quiet social-btn" onClick={() => onSocialLogin("google")} aria-label="Connexion avec Google">
          <span className="social-icon">G</span> Continuer avec Google
        </button>
        <button type="button" className="button button-quiet social-btn" onClick={() => onSocialLogin("github")} aria-label="Connexion avec GitHub">
          <span className="social-icon">🐙</span> Continuer avec GitHub
        </button>
      </div>

      <p className="auth-switch">Pas encore de compte ? <a href="#/inscription" onClick={(e) => { e.preventDefault(); onNavigate("inscription"); }}>Créer un compte</a></p>
    </AuthFrame>
  );
}

function onSocialLogin(provider: "google" | "github") {
  // Mode démo : aucun serveur OAuth n'est connecté. On simule le flux pour l'interface.
  const existing = document.getElementById("social-notice");
  if (existing) existing.remove();
  const notice = document.createElement("div");
  notice.id = "social-notice";
  notice.className = "notice notice-info";
  notice.innerHTML = `<span>Connexion avec ${provider === "google" ? "Google" : "GitHub"} — mode démonstration. Aucun compte n'est créé côté serveur. Veuillez utiliser l'identifiant et le mot de passe pour un compte local.</span>`;
  const form = document.querySelector(".form-stack");
  if (form) form.parentNode?.insertBefore(notice, form.nextSibling);
}

export function SignupPage({ onNavigate, onSession }: { onNavigate: Nav; onSession: (session: Session, extra: { student?: StudentProfile; organization?: OrganizationProfile }) => void }) {
  const [role, setRole] = useState<SignupRole | null>(null);
  const [fieldValue, setFieldValue] = useState<FieldValue>({ field: "", specialty: "" });
  const { busy, error, setError, run } = useSubmit();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role) return;
    const form = new FormData(event.currentTarget);
    const email = text(form, "email"), password = String(form.get("password") ?? ""), name = text(form, "name");
    if (!name) return setError("Indique ton nom.");
    if (!emailPattern.test(email)) return setError("Saisis une adresse e-mail valide.");
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== String(form.get("confirm") ?? "")) return setError("Les deux mots de passe ne correspondent pas.");
    if (!form.get("terms")) return setError("Accepte les conditions d’utilisation pour continuer.");
    if (role === "student" && !fieldValue.field) return setError("Choisis ta famille d’études.");
    void run(async () => {
      // Le rôle envoyé n'est qu'une demande : le serveur n'accepte que « student » et « organization ».
      const session = await authService.signup({ role, email, password, name });
      if (role === "student") {
        const profile: StudentProfile = { name, email, university: text(form, "university"), field: fieldValue.field, sharePresence: false };
        if (fieldValue.specialty) profile.specialty = fieldValue.specialty;
        onSession(session, { student: profile });
      } else {
        onSession(session, { organization: { name: text(form, "organization"), type: text(form, "type"), country: text(form, "country"), email, description: text(form, "description") } });
      }
    });
  }

  if (!role) {
    return (
      <AuthFrame eyebrow="Inscription" title="Rejoins Student World AI." intro="Choisis le type de compte à créer. Les comptes d’administration ne se créent pas ici." onNavigate={onNavigate}>
        <div className="role-choice">
          <button type="button" className="role-card" onClick={() => setRole("student")}><span className="role-ico"><Glyph name="school" /></span><strong>Je suis étudiant</strong><small>Opportunités, candidatures, bibliothèque, assistant IA et entraide.</small></button>
          <button type="button" className="role-card" onClick={() => setRole("organization")}><span className="role-ico"><Glyph name="apartment" /></span><strong>Je représente une organisation</strong><small>Entreprise, ONG, université, association : publie des offres et reçois des candidatures.</small></button>
        </div>
        <p className="auth-switch">Déjà inscrit ? <a href="#/connexion" onClick={(e) => { e.preventDefault(); onNavigate("connexion"); }}>Se connecter</a></p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame wide eyebrow={role === "student" ? "Compte étudiant" : "Compte organisation"} title={role === "student" ? "Crée ton espace étudiant." : "Crée l’espace de ton organisation."} intro={role === "student" ? "Quelques informations pour personnaliser ton expérience. Tu pourras tout modifier plus tard." : "Le profil sera vérifié par l’équipe avant toute publication d’offre."} onNavigate={onNavigate}>
      <form className="form-stack" onSubmit={submit} noValidate>
        {role === "organization" && (
          <>
            <label className="field"><span>Nom de l’organisation</span><input name="organization" required maxLength={120} /></label>
            <div className="form-grid">
              <label className="field"><span>Type</span><select name="type" required defaultValue=""><option value="" disabled>Choisir</option>{["Entreprise", "ONG / association", "Université ou établissement", "Institution publique", "Autre"].map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="field"><span>Pays</span><input name="country" required maxLength={60} /></label>
            </div>
            <label className="field"><span>Présentation courte</span><textarea name="description" rows={3} maxLength={400} /></label>
          </>
        )}
        <label className="field"><span>{role === "student" ? "Nom complet" : "Nom du responsable du compte"}</span><input name="name" autoComplete="name" required maxLength={100} /></label>
        <label className="field"><span>Adresse e-mail{role === "organization" ? " professionnelle" : ""}</span><input name="email" type="email" autoComplete="email" required /></label>
        {role === "student" && (
          <>
            <label className="field"><span>Université ou école</span><input name="university" required maxLength={120} /></label>
            <FieldPicker value={fieldValue} onChange={setFieldValue} />
          </>
        )}
        <div className="form-grid">
          <PasswordInput name="password" label="Mot de passe" autoComplete="new-password" hint="10 caractères minimum, avec lettres et chiffres." />
          <PasswordInput name="confirm" label="Confirmer" autoComplete="new-password" />
        </div>
        <label className="check-row"><input type="checkbox" name="terms" /><span>J’accepte les conditions d’utilisation et la politique de confidentialité.</span></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button button-secondary" type="button" onClick={() => { setRole(null); setError(""); }}>Changer de type</button>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Création…" : "Créer mon compte"}</button>
        </div>
      </form>
    </AuthFrame>
  );
}

export function ForgotPasswordPage({ onNavigate }: { onNavigate: Nav }) {
  const { busy, error, setError, run } = useSubmit();
  const [done, setDone] = useState<null | boolean>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = text(new FormData(event.currentTarget), "email");
    if (!emailPattern.test(email)) return setError("Saisis une adresse e-mail valide.");
    void run(async () => { setDone((await authService.requestPasswordReset(email)).delivered); });
  }
  return (
    <AuthFrame eyebrow="Mot de passe oublié" title="Réinitialiser ton mot de passe." intro="Indique ton adresse e-mail : si un compte existe, un lien de réinitialisation lui sera envoyé." onNavigate={onNavigate}>
      {done === null ? (
        <form className="form-stack" onSubmit={submit} noValidate>
          <label className="field"><span>Adresse e-mail</span><input name="email" type="email" autoComplete="email" required autoFocus /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Envoi…" : "Envoyer le lien"}</button>
        </form>
      ) : (
        <div className={`notice ${done ? "notice-info" : "notice-warning"}`} role="status"><Glyph name={done ? "mark_email_read" : "info"} /><span>{done ? "Si un compte correspond à cette adresse, un e-mail vient de partir. Pense à vérifier tes courriers indésirables." : "Aucun service d’e-mail n’est connecté dans cette version : aucun message n’a été envoyé. La réinitialisation sera disponible avec le service de comptes en ligne."}</span></div>
      )}
      <p className="auth-switch"><a href="#/connexion" onClick={(e) => { e.preventDefault(); onNavigate("connexion"); }}>← Retour à la connexion</a></p>
    </AuthFrame>
  );
}

export function ResetPasswordPage({ token, onNavigate }: { token: string; onNavigate: Nav }) {
  const { busy, error, setError, run } = useSubmit();
  const [done, setDone] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== String(form.get("confirm") ?? "")) return setError("Les deux mots de passe ne correspondent pas.");
    void run(async () => { await authService.resetPassword(token, password); setDone(true); });
  }
  return (
    <AuthFrame eyebrow="Nouveau mot de passe" title="Choisis un nouveau mot de passe." intro="Le lien reçu par e-mail est à usage unique." onNavigate={onNavigate}>
      {!token ? <div className="notice notice-warning"><Glyph name="link_off" /><span>Lien incomplet ou expiré. <a href="#/mot-de-passe-oublie" onClick={(e) => { e.preventDefault(); onNavigate("mot-de-passe-oublie"); }}>Demander un nouveau lien</a></span></div>
        : done ? <div className="notice notice-info" role="status"><Glyph name="task_alt" /><span>Mot de passe modifié. Tu peux te connecter.</span></div>
        : <form className="form-stack" onSubmit={submit} noValidate>
            <PasswordInput name="password" label="Nouveau mot de passe" autoComplete="new-password" hint="10 caractères minimum, avec lettres et chiffres." />
            <PasswordInput name="confirm" label="Confirmer" autoComplete="new-password" />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
          </form>}
      <p className="auth-switch"><a href="#/connexion" onClick={(e) => { e.preventDefault(); onNavigate("connexion"); }}>Aller à la connexion</a></p>
    </AuthFrame>
  );
}

export function VerifyEmailPage({ token, session, onNavigate }: { token: string; session: Session | null; onNavigate: Nav }) {
  const [state, setState] = useState<"idle" | "pending" | "ok" | "error">(token ? "pending" : "idle");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authService.verifyEmail(token).then(() => { if (!cancelled) setState("ok"); }).catch((e: unknown) => { if (!cancelled) { setState("error"); setMessage(e instanceof AuthError ? e.message : "Vérification impossible."); } });
    return () => { cancelled = true; };
  }, [token]);
  return (
    <AuthFrame eyebrow="Vérification de l’e-mail" title={token ? (state === "ok" ? "Adresse confirmée." : state === "error" ? "Vérification impossible." : "Vérification en cours…") : "Inscription enregistrée."} intro={token ? "Nous contrôlons ton lien de confirmation." : "Un e-mail de confirmation est nécessaire pour activer toutes les fonctions du compte."} onNavigate={onNavigate}>
      {!token && <div className={`notice ${authService.mode === "server" ? "notice-info" : "notice-warning"}`}><Glyph name="mark_email_unread" /><span>{authService.mode === "server" ? "Consulte ta boîte de réception et clique sur le lien reçu." : "Aucun service d’e-mail n’est connecté en mode démonstration : aucun message n’a été envoyé."}</span></div>}
      {state === "error" && <p className="form-error" role="alert">{message}</p>}
      {session && <button className="button button-primary auth-submit" type="button" onClick={() => onNavigate(homeFor(session.role))}>Continuer vers mon espace</button>}
      {!session && <p className="auth-switch"><a href="#/connexion" onClick={(e) => { e.preventDefault(); onNavigate("connexion"); }}>Se connecter</a></p>}
    </AuthFrame>
  );
}
