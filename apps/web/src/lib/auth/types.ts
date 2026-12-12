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

// Constructeurs locaux : `ok`/`err` du cœur ne sont pas importables à l'exécution par Next.js
// (imports `.js` vers des sources `.ts`, non résolus par Turbopack). Seul le type `Result` est partagé.
export const authOk = <T>(value: T): AuthResult<T> => ({ ok: true, value });
export const authErr = <T = never>(error: AuthError): AuthResult<T> => ({ ok: false, error });
