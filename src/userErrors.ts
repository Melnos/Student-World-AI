export type ErrorContext = "auth" | "assistant" | "sync" | "upload" | "general";

const TECHNICAL_PATTERN =
  /firebase|supabase|render|vite_|cors_origin|econnrefused|unexpected token|internal server|non configuré|not configured|fonctions?\s+firebase|rôle sécurisé|\bhttp\s*\d{3}\b|auth\/[a-z-]+|api_key|permission_denied|resource_exhausted|\bbackend\b|mod[eè]les?\s+(disponibles?|ia)|aucun.*r[eé]pondu|gemini|openai/i;

const NETWORK_PATTERN =
  /network-request-failed|failed to fetch|networkerror|load failed|err_network|err_internet|impossible de joindre|offline|hors ligne|fetch failed/i;

export function toUserErrorMessage(
  error: unknown,
  language: "fr" | "en" = "fr",
  context: ErrorContext = "general",
): string {
  const isFr = language === "fr";
  const raw = error instanceof Error ? error.message.trim() : typeof error === "string" ? error.trim() : "";

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return isFr
      ? "Vous êtes hors ligne. Vérifiez votre connexion Internet puis réessayez."
      : "You are offline. Please check your internet connection and try again.";
  }

  if (NETWORK_PATTERN.test(raw)) {
    return isFr
      ? "Vous semblez être hors ligne ou le réseau est instable. Vérifiez votre connexion puis réessayez."
      : "You appear to be offline or the network is unstable. Please check your connection and try again.";
  }

  if (/auth\/invalid-credential|auth\/wrong-password|auth\/user-not-found|auth\/invalid-login-credentials/i.test(raw)) {
    return isFr
      ? "Adresse e-mail ou mot de passe incorrect."
      : "Incorrect email address or password.";
  }

  if (/auth\/email-already-in-use/i.test(raw)) {
    return isFr
      ? "Un compte existe déjà avec cette adresse e-mail."
      : "An account already exists with this email address.";
  }

  if (/auth\/weak-password/i.test(raw)) {
    return isFr
      ? "Votre mot de passe est trop court ou trop simple."
      : "Your password is too short or too simple.";
  }

  if (/auth\/invalid-email/i.test(raw)) {
    return isFr
      ? "Veuillez saisir une adresse e-mail valide."
      : "Please enter a valid email address.";
  }

  if (/auth\/user-disabled/i.test(raw)) {
    return isFr
      ? "Ce compte est temporairement désactivé. Contactez l’assistance si besoin."
      : "This account is temporarily disabled. Please contact support if needed.";
  }

  if (/auth\/too-many-requests/i.test(raw)) {
    return isFr
      ? "Trop de tentatives récentes. Patientez quelques minutes avant de réessayer."
      : "Too many recent attempts. Please wait a few minutes before trying again.";
  }

  if (/auth\/requires-recent-login|reconnecte-toi|sign in again/i.test(raw)) {
    return isFr
      ? "Par sécurité, veuillez vous reconnecter avant de modifier ce paramètre."
      : "For security, please sign in again before updating this setting.";
  }

  if (/auth\/popup-blocked|auth\/popup-closed-by-user|auth\/cancelled-popup-request/i.test(raw)) {
    return isFr
      ? "La fenêtre de connexion a été bloquée ou fermée avant la fin. Réessayez."
      : "The sign-in window was blocked or closed before finishing. Please try again.";
  }

  if (/auth\/account-exists-with-different-credential/i.test(raw)) {
    return isFr
      ? "Un compte existe déjà avec cette adresse e-mail via une autre méthode de connexion."
      : "An account already exists with this email using a different sign-in method.";
  }

  if (/auth\/invalid-phone-number|auth\/missing-phone-number/i.test(raw)) {
    return isFr
      ? "Indique un numéro de téléphone international valide (ex. +22901000000 ou +33612345678)."
      : "Please enter a valid international phone number (e.g. +33612345678).";
  }

  if (/auth\/invalid-verification-code|auth\/missing-verification-code/i.test(raw)) {
    return isFr
      ? "Le code SMS saisi est incorrect. Vérifie les 6 chiffres reçus."
      : "The SMS code entered is incorrect. Please check the 6 digits you received.";
  }

  if (/auth\/code-expired/i.test(raw)) {
    return isFr
      ? "Ce code SMS a expiré. Demande l’envoi d’un nouveau code."
      : "This SMS code has expired. Please request a new code.";
  }

  if (/auth\/credential-already-in-use|auth\/provider-already-linked/i.test(raw)) {
    return isFr
      ? "Ce numéro est déjà associé à un autre compte."
      : "This phone number is already linked to another account.";
  }

  if (/auth\/billing-not-enabled/i.test(raw)) {
    return isFr
      ? "L’envoi de SMS réels nécessite l’activation du forfait facturé (Blaze) sur le projet d’authentification."
      : "Sending real SMS messages requires an active billing plan (Blaze) on the authentication project.";
  }

  if (/auth\/operation-not-allowed/i.test(raw)) {
    return isFr
      ? "L’authentification par téléphone (ou la région de ce pays, ex. Bénin +229) n’est pas encore activée dans la console d’authentification."
      : "Phone sign-in (or this country region) is not enabled yet in the authentication console.";
  }

  if (/auth\/quota-exceeded/i.test(raw)) {
    return isFr
      ? "Le quota quotidien de SMS a été atteint. Réessayez demain."
      : "The daily SMS quota has been reached. Please try again tomorrow.";
  }

  if (/auth\/captcha-check-failed|auth\/unauthorized-domain|auth\/invalid-app-credential/i.test(raw)) {
    return isFr
      ? "La vérification anti-robot ou le domaine actuel n’est pas encore autorisé pour les SMS."
      : "The anti-spam check or current domain is not authorized for SMS verification.";
  }

  if (/401|unauthorized|expired token|session.*expir/i.test(raw)) {
    return isFr
      ? "Votre session a expiré. Veuillez vous reconnecter pour continuer."
      : "Your session has expired. Please sign in again to continue.";
  }

  if (/quota|resource_exhausted|trop de demandes|429/i.test(raw)) {
    return isFr
      ? "Le service est très sollicité pour le moment. Réessayez dans quelques instants."
      : "The service is busy right now. Please try again in a few moments.";
  }

  if (context === "assistant" && (TECHNICAL_PATTERN.test(raw) || !raw)) {
    return isFr
      ? "L’assistant est momentanément indisponible. Actualisez la page ou réessayez dans quelques instants."
      : "The assistant is temporarily unavailable. Refresh the page or try again in a moment.";
  }

  if (context === "sync" && (TECHNICAL_PATTERN.test(raw) || !raw)) {
    return isFr
      ? "Un problème est survenu lors de la synchronisation. Veuillez actualiser la page ou vous reconnecter si cela persiste."
      : "A sync problem occurred. Please refresh the page or sign in again if this continues.";
  }

  if (context === "upload" && (TECHNICAL_PATTERN.test(raw) || !raw)) {
    return isFr
      ? "Impossible de traiter ce fichier pour le moment. Vérifiez votre connexion puis réessayez."
      : "Unable to process this file right now. Check your connection and try again.";
  }

  if (context === "auth" && (TECHNICAL_PATTERN.test(raw) || !raw)) {
    return isFr
      ? "Un problème est survenu lors de la connexion. Actualisez la page ou réessayez dans un instant."
      : "Something went wrong while signing in. Please refresh the page or try again shortly.";
  }

  if (!raw || TECHNICAL_PATTERN.test(raw)) {
    return isFr
      ? "Un problème est survenu. Veuillez actualiser la page ou vous reconnecter si cela persiste."
      : "Something went wrong. Please refresh the page or sign in again if this continues.";
  }

  return raw;
}
