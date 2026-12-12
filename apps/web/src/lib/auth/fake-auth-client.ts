import type { AuthError as SupabaseAuthError, User } from "@supabase/supabase-js";
import type { AuthClient } from "./types";

// Faux client Supabase Auth pour les tests unitaires : aucune requête réseau.

type FakeAuthOptions = {
  user?: Pick<User, "id" | "user_metadata"> | null;
  oauthUrl?: string | null;
  failWith?: string;
};

function supabaseError(message: string): SupabaseAuthError {
  return Object.assign(new Error(message), {
    name: "AuthApiError",
    status: 400,
    code: "unexpected_failure",
    __isAuthError: true,
  }) as unknown as SupabaseAuthError;
}

export type FakeAuthClient = AuthClient & {
  calls: { method: string; args: unknown[] }[];
};

export function createFakeAuthClient(options: FakeAuthOptions = {}): FakeAuthClient {
  const calls: FakeAuthClient["calls"] = [];
  const error = options.failWith ? supabaseError(options.failWith) : null;

  const fake = {
    calls,
    getUser: async (...args: unknown[]) => {
      calls.push({ method: "getUser", args });
      if (error || !options.user)
        return { data: { user: null }, error: error ?? supabaseError("no session") };
      return { data: { user: options.user }, error: null };
    },
    signInWithOAuth: async (...args: unknown[]) => {
      calls.push({ method: "signInWithOAuth", args });
      if (error) return { data: { provider: "github", url: null }, error };
      return { data: { provider: "github", url: options.oauthUrl ?? null }, error: null };
    },
    exchangeCodeForSession: async (...args: unknown[]) => {
      calls.push({ method: "exchangeCodeForSession", args });
      return { data: { session: null, user: null }, error };
    },
    signOut: async (...args: unknown[]) => {
      calls.push({ method: "signOut", args });
      return { error };
    },
  };
  return fake as unknown as FakeAuthClient;
}
