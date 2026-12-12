import { getAuthenticatedUser } from "./session";
import { type AuthClient, type AuthenticatedUser, type AuthResult, authErr } from "./types";

/**
 * Garde d'accès des pages protégées : le proxy ne suffit pas (D-030, docs Next.js « Data Security »).
 * `onUnauthenticated` doit interrompre le rendu (par exemple `redirect` de Next.js).
 */
export async function requireUser(
  auth: AuthClient,
  onUnauthenticated: () => never,
): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser(auth);
  if (!user) return onUnauthenticated();
  return user;
}

/**
 * Garde d'accès des Server Actions : sans session valide, l'action n'est pas exécutée
 * et renvoie l'erreur typée `unauthenticated`.
 */
export async function withAuthenticatedUser<T>(
  auth: AuthClient,
  action: (user: AuthenticatedUser) => Promise<AuthResult<T>>,
): Promise<AuthResult<T>> {
  const user = await getAuthenticatedUser(auth);
  if (!user) {
    return authErr({ code: "unauthenticated", message: "Aucune session valide" });
  }
  return action(user);
}
