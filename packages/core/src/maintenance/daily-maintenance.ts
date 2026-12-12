import type { ProviderError } from "../domain/provider-error.js";
import type { EventLog } from "../ports/event-log.js";
import type { ProjectRepository } from "../ports/project-repository.js";
import type { RunRepository } from "../ports/run-repository.js";
import { err, ok, type Result } from "../result.js";

/** Une exécution `running` depuis plus de 6 h est considérée comme perdue (D-025). */
export const STALE_RUN_AFTER_MS = 6 * 60 * 60 * 1000;

export type DailyMaintenanceDependencies = {
  runs: RunRepository;
  projects: ProjectRepository;
  events: EventLog;
};

export type DailyMaintenanceReport = {
  failedRunIds: string[];
  tickedProjectIds: string[];
  /** Échecs ponctuels : la tâche continue sur les autres éléments. */
  failures: { target: string; error: ProviderError }[];
};

export type DailyMaintenanceError = {
  code: "storage_error";
  message: string;
  cause: ProviderError;
};

const SYSTEM_ACTOR = { actorType: "system", actorId: "daily-maintenance" } as const;

/**
 * Tâche quotidienne (D-025, `/api/cron/daily`) : passe en `failed` les exécutions bloquées
 * depuis plus de 6 h, puis écrit `system.daily_tick` pour chaque projet actif.
 * Le recalcul des alertes de budget arrivera avec les garde-fous (#17).
 */
export const runDailyMaintenance = async (
  deps: DailyMaintenanceDependencies,
  now: Date,
): Promise<Result<DailyMaintenanceReport, DailyMaintenanceError>> => {
  const report: DailyMaintenanceReport = { failedRunIds: [], tickedProjectIds: [], failures: [] };

  const stale = await deps.runs.listRunningStartedBefore(
    new Date(now.getTime() - STALE_RUN_AFTER_MS),
  );
  if (!stale.ok) return err(storageError(stale.error));
  for (const run of stale.value) {
    const failed = await deps.runs.markFailed(run.id, now);
    if (!failed.ok) {
      report.failures.push({ target: `run:${run.id}`, error: failed.error });
      continue;
    }
    const logged = await deps.events.append({
      ...SYSTEM_ACTOR,
      projectId: run.projectId,
      runId: run.id,
      type: "run.finished",
      payload: {
        runId: run.id,
        status: "failed",
        durationMs: run.startedAt ? now.getTime() - run.startedAt.getTime() : 0,
        costMicroUsd: run.costMicroUsd,
        pullRequestUrl: run.pullRequestUrl,
      },
    });
    if (logged.ok) report.failedRunIds.push(run.id);
    else report.failures.push({ target: `run:${run.id}`, error: logged.error });
  }

  const projects = await deps.projects.listActive();
  if (!projects.ok) return err(storageError(projects.error));
  for (const project of projects.value) {
    const logged = await deps.events.append({
      ...SYSTEM_ACTOR,
      projectId: project.id,
      runId: null,
      type: "system.daily_tick",
      payload: {},
    });
    if (logged.ok) report.tickedProjectIds.push(project.id);
    else report.failures.push({ target: `project:${project.id}`, error: logged.error });
  }
  return ok(report);
};

const storageError = (cause: ProviderError): DailyMaintenanceError => ({
  code: "storage_error",
  message: `stockage indisponible : ${cause.message}`,
  cause,
});
