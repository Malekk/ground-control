import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { LOGIN_PATH } from "./paths";
import { requireUser, withAuthenticatedUser } from "./require-user";
import type { AuthenticatedUser, AuthResult } from "./types";

/** Utilisateur connecté pour la requête courante, ou redirection vers la page de connexion. */
export async function requireCurrentUser(): Promise<AuthenticatedUser> {
  const supabase = await createSupabaseServerClient();
  return requireUser(supabase.auth, () => redirect(LOGIN_PATH));
}

/** À utiliser dans chaque Server Action métier : erreur `unauthenticated` sans session valide. */
export async function authenticatedAction<T>(
  action: (user: AuthenticatedUser) => Promise<AuthResult<T>>,
): Promise<AuthResult<T>> {
  const supabase = await createSupabaseServerClient();
  return withAuthenticatedUser(supabase.auth, action);
}
