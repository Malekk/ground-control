import type { Result } from "@ground-control/core";

// Mode de test de bout en bout (D-027) : l'application branche les fakes des ports
// (`@ground-control/core/testing`) à la place des adaptateurs externes.
// Il ne doit jamais pouvoir s'activer en production.

export type E2ETestModeError = { code: "e2e_mode_in_production"; message: string };

type ModeEnv = Record<string, string | undefined>;

export function resolveE2ETestMode(env: ModeEnv): Result<boolean, E2ETestModeError> {
  const enabled = env.E2E_TEST_MODE === "1";
  if (enabled && env.VERCEL_ENV === "production") {
    return {
      ok: false,
      error: {
        code: "e2e_mode_in_production",
        message: "E2E_TEST_MODE=1 est interdit en production (VERCEL_ENV=production).",
      },
    };
  }
  return { ok: true, value: enabled };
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
