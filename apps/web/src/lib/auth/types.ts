import type { Result } from "@ground-control/core";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Sous-ensemble de Supabase Auth utilisé par l'application : facile à simuler en test. */
export type AuthClient = Pick<
  SupabaseClient["auth"],
  "getUser" | "signInWithOAuth" | "exchangeCodeForSession" | "signOut"
>;

/** Utilisateur connecté, tel que l'application le voit. */
export type AuthenticatedUser = {
  id: string;
  githubLogin: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

/** Codes des erreurs attendues du parcours de connexion (D-029). */
export type AuthErrorCode =
  | "provider_unavailable"
  | "missing_code"
  | "code_exchange_failed"
  | "sign_out_failed"
  | "unauthenticated";

export type AuthError = { code: AuthErrorCode; message: string };

export type AuthResult<T> = Result<T, AuthError>;
