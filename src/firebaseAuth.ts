import {
  EmailAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  PhoneAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  linkWithPhoneNumber,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updatePhoneNumber,
  type ConfirmationResult,
  type User,
} from "firebase/auth";
import { firebaseAuth } from "./firebase";
import { backendRequest } from "./backendApi";
import type { SignupRole } from "./auth";

function requireAuth() {
  if (!firebaseAuth) throw new Error("L’authentification du projet n’est pas prête.");
  return firebaseAuth;
}

export async function registerWithEmail(email: string, password: string): Promise<User> {
  const credential = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
  await sendEmailVerification(credential.user, { url: `${window.location.origin}/#/verification-email` });
  return credential.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  return credential.user;
}

export async function loginWithProvider(providerName: "Google" | "GitHub"): Promise<User> {
  const provider = providerName === "Google" ? new GoogleAuthProvider() : new GithubAuthProvider();
  const credential = await signInWithPopup(requireAuth(), provider);
  return credential.user;
}

export async function provisionAccount(
  role: SignupRole,
  profile: Record<string, string>,
): Promise<{ role: "student" | "organization" | "admin" | "superadmin"; previousAccountId: string }> {
  return backendRequest<{ role: "student" | "organization" | "admin" | "superadmin"; previousAccountId: string }>(
    "/api/auth/provision",
    { role, profile },
  );
}

export function notifyAuthProfileReady(): void {
  window.dispatchEvent(new Event("student-world-ai:auth-ready"));
}

export async function provisionAdminAccount(input: { name: string; email: string; password: string }): Promise<void> {
  await backendRequest<{ ok: true }>("/api/admin/accounts", input);
}

export async function updateAdminAccount(uid: string, action: "suspend" | "restore" | "remove"): Promise<void> {
  await backendRequest<{ ok: true }>(`/api/admin/accounts/${encodeURIComponent(uid)}`, { action });
}

export async function sendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user, { url: `${window.location.origin}/#/verification-email` });
}

export async function refreshVerifiedUser(user: User): Promise<boolean> {
  await reload(user);
  if (user.emailVerified) await user.getIdToken(true);
  return user.emailVerified;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(requireAuth(), email.trim(), { url: `${window.location.origin}/#/connexion` });
}

export async function updateCurrentPassword(current: string, next: string): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user?.email) throw new Error("Connecte-toi de nouveau pour modifier ton mot de passe.");
  const credential = EmailAuthProvider.credential(user.email, current);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, next);
}

export type PhoneSmsSession =
  | { kind: "confirmation"; result: ConfirmationResult; phone: string }
  | { kind: "verificationId"; verificationId: string; phone: string };

let activeRecaptcha: RecaptchaVerifier | null = null;

export function cleanupPhoneRecaptcha(): void {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore cleanup error
    }
    activeRecaptcha = null;
  }
}

export function normalizeE164Phone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s().-]+/g, "");
  if (!/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    throw new Error("Entre un numéro au format international (ex. +2290100000000 ou +33612345678).");
  }
  return cleaned;
}

export async function startPhoneSmsVerification(rawPhone: string, containerId: string): Promise<PhoneSmsSession> {
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("Connecte-toi de nouveau avant de vérifier ton numéro par SMS.");
  const phone = normalizeE164Phone(rawPhone);
  cleanupPhoneRecaptcha();
  const container = document.getElementById(containerId);
  if (!container) throw new Error("Zone de vérification momentanément indisponible. Réessaie.");
  container.innerHTML = "";
  const verifier = new RecaptchaVerifier(auth, containerId, { size: "invisible" });
  activeRecaptcha = verifier;
  try {
    const result = await linkWithPhoneNumber(user, phone, verifier);
    return { kind: "confirmation", result, phone };
  } catch (err: unknown) {
    const code = typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
    if (code === "auth/provider-already-linked") {
      const provider = new PhoneAuthProvider(auth);
      const verificationId = await provider.verifyPhoneNumber(phone, verifier);
      return { kind: "verificationId", verificationId, phone };
    }
    cleanupPhoneRecaptcha();
    throw err;
  }
}

export async function confirmPhoneSmsVerification(session: PhoneSmsSession, rawCode: string): Promise<string> {
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("Connecte-toi de nouveau pour finaliser la vérification SMS.");
  const code = rawCode.trim().replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) {
    throw new Error("Saisis le code SMS à 6 chiffres reçu sur ton téléphone.");
  }
  try {
    if (session.kind === "confirmation") {
      const res = await session.result.confirm(code);
      return res.user.phoneNumber ?? session.phone;
    }
    const credential = PhoneAuthProvider.credential(session.verificationId, code);
    await updatePhoneNumber(user, credential);
    await reload(user);
    return user.phoneNumber ?? session.phone;
  } finally {
    cleanupPhoneRecaptcha();
  }
}

export async function logoutFirebase(): Promise<void> {
  await signOut(requireAuth());
}

export function watchFirebaseUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(requireAuth(), callback);
}
