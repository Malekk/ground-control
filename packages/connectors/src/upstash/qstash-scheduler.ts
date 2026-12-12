import {
  err,
  ok,
  type ProviderError,
  providerError,
  type Result,
  type ScheduledMessage,
  type ScheduleRequest,
  type Scheduler,
  scheduleRequestSchema,
} from "@ground-control/core";
import { z } from "zod";
import { upstashUnavailable } from "./errors.js";

/** Sous-ensemble du client `@upstash/qstash` utilisé ici (injecté, factice en test). */
export type QStashPublisher = {
  publishJSON(request: {
    url: string;
    body: unknown;
    delay?: number;
    deduplicationId?: string;
  }): Promise<unknown>;
};

const publishResponseSchema = z.object({ messageId: z.string().min(1) });

/**
 * Tâches différées via QStash : l'appel arrive plus tard, signé, sur une route
 * `/api/...` de l'application. `appUrl` est l'origine publique (`NEXT_PUBLIC_APP_URL`).
 */
export class QStashScheduler implements Scheduler {
  constructor(
    private readonly qstash: QStashPublisher,
    private readonly appUrl: string,
  ) {}

  async schedule(request: ScheduleRequest): Promise<Result<ScheduledMessage, ProviderError>> {
    const parsed = scheduleRequestSchema.safeParse(request);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const { path, body, delaySeconds, deduplicationId } = parsed.data;
    let reply: unknown;
    try {
      reply = await this.qstash.publishJSON({
        url: new URL(path, this.appUrl).toString(),
        body,
        ...(delaySeconds > 0 ? { delay: delaySeconds } : {}),
        ...(deduplicationId ? { deduplicationId } : {}),
      });
    } catch {
      return err(upstashUnavailable("QStash"));
    }
    const response = publishResponseSchema.safeParse(reply);
    return response.success
      ? ok({ messageId: response.data.messageId })
      : err(providerError("invalid_response", "réponse inattendue de QStash"));
  }
}
