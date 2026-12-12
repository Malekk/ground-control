import { z } from "zod";
import { idSchema } from "../domain/common.js";
import {
  actorTypeSchema,
  EVENT_TYPES,
  type Event,
  type EventType,
  type NewEvent,
} from "../domain/event.js";
import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

export const EVENT_QUERY_MAX_LIMIT = 500;

export const eventQuerySchema = z.object({
  projectId: idSchema,
  types: z
    .array(z.custom<EventType>((value) => EVENT_TYPES.includes(value as EventType)))
    .optional(),
  actorType: actorTypeSchema.optional(),
  /** Événements créés à partir de cette date (incluse). */
  since: z.date().optional(),
  limit: z.number().int().positive().max(EVENT_QUERY_MAX_LIMIT).default(100),
});
export type EventQuery = z.input<typeof eventQuerySchema>;

/**
 * Port vers le journal (table `events`), en ajout seul : aucune méthode de
 * modification ni de suppression n'existe, volontairement.
 */
export interface EventLog {
  append(event: NewEvent): Promise<Result<Event, ProviderError>>;
  /** Événements du projet, du plus récent au plus ancien. */
  list(query: EventQuery): Promise<Result<Event[], ProviderError>>;
}
