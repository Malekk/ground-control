import type { ProviderError } from "../domain/provider-error.js";
import {
  type Lock,
  type LockProvider,
  lockKeys,
  RUN_LOCK_TTL_SECONDS,
} from "../ports/lock-provider.js";
import { err, ok, type Result } from "../result.js";

export type RunLocks = { project: Lock; ticket: Lock };

export type RunLockError =
  | { code: "project_busy"; message: string }
  | { code: "ticket_busy"; message: string }
  | { code: "lock_unavailable"; message: string; cause: ProviderError };

/**
 * Prend le verrou du projet puis celui du ticket avant de lancer une exécution : une seule
 * exécution à la fois par projet, et jamais deux pour le même ticket (D-021, D-025).
 */
export const acquireRunLocks = async (
  locks: LockProvider,
  target: { projectId: string; ticketId: string },
): Promise<Result<RunLocks, RunLockError>> => {
  const project = await locks.acquire(lockKeys.project(target.projectId), RUN_LOCK_TTL_SECONDS);
  if (!project.ok) return err(unavailable(project.error));
  if (!project.value) {
    return err({ code: "project_busy", message: "une exécution est déjà en cours sur ce projet" });
  }
  const ticket = await locks.acquire(lockKeys.ticket(target.ticketId), RUN_LOCK_TTL_SECONDS);
  if (!ticket.ok || !ticket.value) {
    await locks.release(project.value);
    return ticket.ok
      ? err({ code: "ticket_busy", message: "ce ticket est déjà en cours d'exécution" })
      : err(unavailable(ticket.error));
  }
  return ok({ project: project.value, ticket: ticket.value });
};

/** Libère les verrous à la fin de l'exécution (le ticket d'abord). */
export const releaseRunLocks = async (locks: LockProvider, held: RunLocks): Promise<void> => {
  await locks.release(held.ticket);
  await locks.release(held.project);
};

const unavailable = (cause: ProviderError): RunLockError => ({
  code: "lock_unavailable",
  message: `verrou indisponible : ${cause.message}`,
  cause,
});
