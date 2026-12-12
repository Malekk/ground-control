import { z } from "zod";
import { idSchema } from "../domain/common.js";
import type { ProviderError } from "../domain/provider-error.js";
import type { DeploymentStatus, DeployProvider } from "../ports/deploy-provider.js";
import { deploymentStatusSchema } from "../ports/deploy-provider.js";
import type { EventLog } from "../ports/event-log.js";
import type { Scheduler } from "../ports/scheduler.js";
import { err, ok, type Result } from "../result.js";

/** Interrogation toutes les 60 s, 30 min au plus (D-024). */
export const DEPLOY_POLL_INTERVAL_SECONDS = 60;
export const DEPLOY_POLL_TIMEOUT_MS = 30 * 60 * 1000;
export const DEPLOY_POLL_PATH = "/api/qstash/deploy-poll";

/** Message QStash d'une interrogation (corps de `/api/qstash/deploy-poll`). */
export const deployPollMessageSchema = z.object({
  projectId: idSchema,
  commitSha: z.string().min(1),
  /** Début du suivi (merge), au format ISO. */
  startedAt: z.iso.datetime(),
  lastStatus: deploymentStatusSchema.nullable(),
  attempt: z.number().int().positive(),
});
export type DeployPollMessage = z.infer<typeof deployPollMessageSchema>;

export type DeployTrackingDependencies = {
  deploy: DeployProvider;
  scheduler: Scheduler;
  events: EventLog;
};

export type DeployPollOutcome =
  | {
      kind: "finished";
      status: Exclude<DeploymentStatus, "pending">;
      deploymentId: string;
      alert: boolean;
    }
  | { kind: "rescheduled"; status: DeploymentStatus | null }
  | { kind: "timed_out"; status: DeploymentStatus | null };

export type DeployTrackingError = {
  code: "deploy_tracking_failed";
  message: string;
  cause: ProviderError;
};

const FINAL_STATUSES: readonly DeploymentStatus[] = ["succeeded", "failed", "cancelled"];
const SYSTEM_ACTOR = { actorType: "system", actorId: "deploy-tracker" } as const;

/** Démarre le suivi après un merge sur la branche principale : première interrogation tout de suite. */
export const startDeployTracking = (
  deps: DeployTrackingDependencies,
  target: { projectId: string; commitSha: string },
  now: Date,
): Promise<Result<DeployPollOutcome, DeployTrackingError>> =>
  pollDeployment(
    deps,
    { ...target, startedAt: now.toISOString(), lastStatus: null, attempt: 1 },
    now,
  );

/**
 * Une interrogation (D-024) : cherche le déploiement de production du commit, écrit
 * `deploy.status_changed` quand le statut change, puis replanifie tant que le statut n'est
 * pas final et que les 30 minutes ne sont pas écoulées. Un échec lève une alerte.
 */
export const pollDeployment = async (
  deps: DeployTrackingDependencies,
  message: DeployPollMessage,
  now: Date,
): Promise<Result<DeployPollOutcome, DeployTrackingError>> => {
  const found = await deps.deploy.getDeploymentForCommit(message.commitSha, "production");
  if (!found.ok && found.error.code !== "not_found") return err(trackingFailed(found.error));
  const deployment = found.ok ? found.value : null;
  const status = deployment?.status ?? null;

  if (deployment && status !== message.lastStatus) {
    const logged = await deps.events.append({
      ...SYSTEM_ACTOR,
      projectId: message.projectId,
      runId: null,
      type: "deploy.status_changed",
      payload: {
        deploymentId: deployment.id,
        commitSha: message.commitSha,
        status: deployment.status,
      },
    });
    if (!logged.ok) return err(trackingFailed(logged.error));
  }

  if (deployment && FINAL_STATUSES.includes(deployment.status)) {
    const finalStatus = deployment.status as Exclude<DeploymentStatus, "pending">;
    return ok({
      kind: "finished",
      status: finalStatus,
      deploymentId: deployment.id,
      alert: finalStatus === "failed",
    });
  }
  if (now.getTime() - new Date(message.startedAt).getTime() >= DEPLOY_POLL_TIMEOUT_MS) {
    return ok({ kind: "timed_out", status });
  }

  const next: DeployPollMessage = { ...message, lastStatus: status, attempt: message.attempt + 1 };
  const scheduled = await deps.scheduler.schedule({
    path: DEPLOY_POLL_PATH,
    body: next,
    delaySeconds: DEPLOY_POLL_INTERVAL_SECONDS,
    deduplicationId: `deploy-poll-${message.commitSha}-${next.attempt}`,
  });
  return scheduled.ok ? ok({ kind: "rescheduled", status }) : err(trackingFailed(scheduled.error));
};

const trackingFailed = (cause: ProviderError): DeployTrackingError => ({
  code: "deploy_tracking_failed",
  message: `suivi du déploiement impossible : ${cause.message}`,
  cause,
});
