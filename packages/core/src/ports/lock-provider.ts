import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

/** Verrou détenu : le jeton identifie le détenteur, seul lui peut le libérer. */
export type Lock = { key: string; token: string };

/** Durée de vie d'un verrou d'exécution : 6 h (D-025). */
export const RUN_LOCK_TTL_SECONDS = 6 * 60 * 60;

/** Clés de verrou normalisées (D-025). */
export const lockKeys = {
  ticket: (ticketId: string) => `lock:ticket:${ticketId}`,
  project: (projectId: string) => `lock:project:${projectId}`,
} as const;

/** Port vers un verrou distribué (Upstash Redis, D-032). */
export interface LockProvider {
  /** Pose le verrou s'il est libre ; `null` s'il est déjà détenu. */
  acquire(key: string, ttlSeconds: number): Promise<Result<Lock | null, ProviderError>>;
  /** Libère le verrou s'il est encore détenu avec ce jeton ; `false` sinon (expiré ou repris). */
  release(lock: Lock): Promise<Result<boolean, ProviderError>>;
}
