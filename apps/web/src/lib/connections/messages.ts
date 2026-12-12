import type { ConnectionErrorCode } from "./use-cases";

// Messages affichés à l'utilisateur. Jamais de détail technique ni de valeur saisie.
export const connectionErrorMessages: Record<ConnectionErrorCode | "unauthenticated", string> = {
  invalid_secret_format: "Le format de la clé ne correspond pas au fournisseur choisi.",
  conflict:
    "Une connexion existe déjà pour ce fournisseur. Supprimez-la avant d'en ajouter une autre.",
  forbidden: "Projet introuvable.",
  not_found: "Connexion introuvable.",
  unavailable: "Le coffre de secrets est indisponible. Réessayez.",
  unauthenticated: "Votre session a expiré. Reconnectez-vous.",
};

type MessageCode = keyof typeof connectionErrorMessages;

function isMessageCode(code: string): code is MessageCode {
  return Object.hasOwn(connectionErrorMessages, code);
}

/** Message pour un code reçu dans l'URL ; un code inconnu donne le message générique. */
export function connectionErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return isMessageCode(code) ? connectionErrorMessages[code] : connectionErrorMessages.unavailable;
}
