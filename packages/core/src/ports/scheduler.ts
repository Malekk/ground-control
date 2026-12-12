import { z } from "zod";
import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

export const scheduleRequestSchema = z.object({
  /** Chemin de l'application qui recevra l'appel signé (ex. `/api/qstash/deploy-poll`). */
  path: z.string().regex(/^\/api\//, "le chemin doit commencer par /api/"),
  body: z.record(z.string(), z.unknown()),
  /** Délai avant l'appel, en secondes. */
  delaySeconds: z.number().int().nonnegative().default(0),
  /** Identifiant de déduplication : deux demandes identiques ne donnent qu'un appel. */
  deduplicationId: z.string().min(1).optional(),
});
export type ScheduleRequest = z.input<typeof scheduleRequestSchema>;

export type ScheduledMessage = { messageId: string };

/**
 * Port vers les tâches différées (Upstash QStash, D-032) : relances, interrogations
 * périodiques. La planification quotidienne est créée par l'humain, hors de ce port.
 */
export interface Scheduler {
  schedule(request: ScheduleRequest): Promise<Result<ScheduledMessage, ProviderError>>;
}
