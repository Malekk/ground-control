import type { AuthErrorCode } from "./types";

// Messages affichés sur la page de connexion. Jamais le détail technique de l'erreur.
const messages: Record<AuthErrorCode, string> = {
  provider_unavailable: "La connexion GitHub est indisponible pour le moment. Réessayez.",
  missing_code: "La connexion a été interrompue. Réessayez.",
  code_exchange_failed: "La connexion a échoué ou a expiré. Réessayez.",
  sign_out_failed: "La déconnexion a échoué. Réessayez.",
  unauthenticated: "Votre session a expiré. Reconnectez-vous.",
};

function isAuthErrorCode(code: string): code is AuthErrorCode {
  return Object.hasOwn(messages, code);
}

export function loginErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return isAuthErrorCode(code) ? messages[code] : messages.code_exchange_failed;
}
