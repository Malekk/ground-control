import { sanitizeRedirectPath } from "./paths";
import { type AuthClient, type AuthResult, authErr, authOk } from "./types";

export const CALLBACK_PATH = "/auth/callback";

/** Démarre la connexion GitHub : renvoie l'URL d'autorisation vers laquelle rediriger. */
export async function startGitHubSignIn(
  auth: AuthClient,
  options: { origin: string; next?: string | null },
): Promise<AuthResult<{ url: string }>> {
  const callback = new URL(CALLBACK_PATH, options.origin);
  callback.searchParams.set("next", sanitizeRedirectPath(options.next));

  const { data, error } = await auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) {
    return authErr({ code: "provider_unavailable", message: error?.message ?? "URL absente" });
  }
  return authOk({ url: data.url });
}

/** Termine la connexion : échange le code OAuth contre une session (cookies). */
export async function completeSignIn(
  auth: AuthClient,
  params: { code: string | null; flowId?: string | null },
): Promise<AuthResult<void>> {
  if (!params.code) return authErr({ code: "missing_code", message: "Code OAuth absent" });

  const { error } = await auth.exchangeCodeForSession(
    params.code,
    params.flowId ? { flowId: params.flowId } : undefined,
  );
  if (error) {
    return authErr({ code: "code_exchange_failed", message: error.message });
  }
  return authOk(undefined);
}

/** Ferme la session courante. */
export async function signOutUser(auth: AuthClient): Promise<AuthResult<void>> {
  const { error } = await auth.signOut();
  if (error) return authErr({ code: "sign_out_failed", message: error.message });
  return authOk(undefined);
}
