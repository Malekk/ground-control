import type { Result } from "@ground-control/core";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { LOGIN_PATH } from "./paths";
import { requireUser, withAuthenticatedUser } from "./require-user";
import type { AuthError, AuthenticatedUser } from "./types";

/** Utilisateur connecté pour la requête courante, ou redirection vers la page de connexion. */
export async function requireCurrentUser(): Promise<AuthenticatedUser> {
  const supabase = await createSupabaseServerClient();
  return requireUser(supabase.auth, () => redirect(LOGIN_PATH));
}

/** À utiliser dans chaque Server Action métier : erreur `unauthenticated` sans session valide. */
export async function authenticatedAction<T, E = AuthError>(
  action: (user: AuthenticatedUser) => Promise<Result<T, E>>,
): Promise<Result<T, E | AuthError>> {
  const supabase = await createSupabaseServerClient();
  return withAuthenticatedUser(supabase.auth, action);
}
