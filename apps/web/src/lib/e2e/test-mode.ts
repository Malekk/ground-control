import { err, ok, type Result } from "@ground-control/core";

// Mode de test de bout en bout (D-027) : l'application branche les fakes des ports
// (`@ground-control/core/testing`) à la place des adaptateurs externes.
// Il ne doit jamais pouvoir s'activer en production.

export type E2ETestModeError = { code: "e2e_mode_in_production"; message: string };

type ModeEnv = Record<string, string | undefined>;

/**
 * Environnement déployé ou build de production : le mode e2e y est interdit. Une préproduction Vercel est
 * publique, elle brancherait la fausse authentification. Les e2e tournent avec `next dev`.
 */
function forbiddenEnvironment(env: ModeEnv): string | null {
  if (env.VERCEL !== undefined && env.VERCEL !== "") return "VERCEL est défini";
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview") {
    return `VERCEL_ENV=${env.VERCEL_ENV}`;
  }
  if (env.NODE_ENV === "production") return "NODE_ENV=production";
  return null;
}

export function resolveE2ETestMode(env: ModeEnv): Result<boolean, E2ETestModeError> {
  const enabled = env.E2E_TEST_MODE === "1";
  const forbidden = enabled ? forbiddenEnvironment(env) : null;
  if (forbidden) {
    return err({
      code: "e2e_mode_in_production",
      message: `E2E_TEST_MODE=1 est interdit hors développement local (${forbidden}).`,
    });
  }
  return ok(enabled);
}

/**
 * Indique si le mode e2e est actif. Une activation en production est un bug de déploiement :
 * on lève une exception pour empêcher le serveur de démarrer (appelé dans `instrumentation.ts`).
 */
export function isE2ETestMode(env: ModeEnv = process.env): boolean {
  const result = resolveE2ETestMode(env);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
