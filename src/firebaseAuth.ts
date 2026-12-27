import {
  EmailAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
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

export async function logoutFirebase(): Promise<void> {
  await signOut(requireAuth());
}

export function watchFirebaseUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(requireAuth(), callback);
}
