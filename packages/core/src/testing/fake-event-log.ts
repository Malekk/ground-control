import { type Event, type NewEvent, newEventSchema } from "../domain/event.js";
import { type ProviderError, providerError } from "../domain/provider-error.js";
import { type EventLog, type EventQuery, eventQuerySchema } from "../ports/event-log.js";
import { err, ok, type Result } from "../result.js";

/** Journal en mémoire, en ajout seul, pour les tests. */
export class FakeEventLog implements EventLog {
  private readonly events: Event[] = [];
  private nextId = 1n;

  constructor(private readonly now: () => Date = () => new Date()) {}

  /** Tous les événements, dans l'ordre d'ajout (copie : le journal ne peut pas être modifié). */
  get all(): readonly Event[] {
    return [...this.events];
  }

  async append(event: NewEvent): Promise<Result<Event, ProviderError>> {
    const parsed = newEventSchema.safeParse(event);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const stored: Event = { ...parsed.data, id: this.nextId++, createdAt: this.now() };
    this.events.push(stored);
    return ok(stored);
  }

  async list(query: EventQuery): Promise<Result<Event[], ProviderError>> {
    const parsed = eventQuerySchema.safeParse(query);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const { projectId, types, actorType, since, limit } = parsed.data;
    const matches = this.events
      .filter((e) => e.projectId === projectId)
      .filter((e) => !types || types.includes(e.type))
      .filter((e) => !actorType || e.actorType === actorType)
      .filter((e) => !since || e.createdAt.getTime() >= since.getTime())
      .reverse()
      .slice(0, limit);
    return ok(matches);
  }
}
