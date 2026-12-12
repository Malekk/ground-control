import { type ProviderError, providerError } from "../domain/provider-error.js";
import {
  type ScheduledMessage,
  type ScheduleRequest,
  type Scheduler,
  scheduleRequestSchema,
} from "../ports/scheduler.js";
import { err, ok, type Result } from "../result.js";

export type FakeScheduledCall = {
  messageId: string;
  path: string;
  body: Record<string, unknown>;
  delaySeconds: number;
};

/** Planificateur en mémoire : enregistre les demandes, déduplique comme QStash. */
export class FakeScheduler implements Scheduler {
  readonly scheduled: FakeScheduledCall[] = [];
  private readonly deduplication = new Map<string, string>();

  async schedule(request: ScheduleRequest): Promise<Result<ScheduledMessage, ProviderError>> {
    const parsed = scheduleRequestSchema.safeParse(request);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const { deduplicationId, path, body, delaySeconds } = parsed.data;
    const existing = deduplicationId ? this.deduplication.get(deduplicationId) : undefined;
    if (existing) return ok({ messageId: existing });
    const messageId = `msg-${this.scheduled.length + 1}`;
    this.scheduled.push({ messageId, path, body, delaySeconds });
    if (deduplicationId) this.deduplication.set(deduplicationId, messageId);
    return ok({ messageId });
  }
}
