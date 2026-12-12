import { type ProviderError, providerError } from "../domain/provider-error.js";
import {
  type CreateTicketInput,
  createTicketInputSchema,
  type ExternalTicket,
  type ExternalTicketState,
  type TicketProvider,
} from "../ports/ticket-provider.js";
import { err, ok, type Result } from "../result.js";

/** Implémentation en mémoire de `TicketProvider`, pour les tests. */
export class FakeTicketProvider implements TicketProvider {
  private readonly tickets = new Map<string, ExternalTicket>();
  private nextNumber = 1;

  constructor(private readonly baseUrl = "https://tickets.example.test/issues") {}

  /** Tickets créés, dans l'ordre de création. */
  get all(): ExternalTicket[] {
    return [...this.tickets.values()];
  }

  async createTicket(input: CreateTicketInput): Promise<Result<ExternalTicket, ProviderError>> {
    const parsed = createTicketInputSchema.safeParse(input);
    if (!parsed.success) return err(providerError("invalid_request", parsed.error.message));
    const externalId = String(this.nextNumber++);
    const ticket: ExternalTicket = {
      externalId,
      url: `${this.baseUrl}/${externalId}`,
      title: parsed.data.title,
      body: parsed.data.body,
      state: "open",
      labels: unique(parsed.data.labels),
      assignees: unique(parsed.data.assignees),
    };
    this.tickets.set(externalId, ticket);
    return ok(ticket);
  }

  async getTicket(externalId: string): Promise<Result<ExternalTicket, ProviderError>> {
    const ticket = this.tickets.get(externalId);
    return ticket ? ok(ticket) : err(notFound(externalId));
  }

  async setTicketState(
    externalId: string,
    state: ExternalTicketState,
  ): Promise<Result<ExternalTicket, ProviderError>> {
    return this.update(externalId, (ticket) => ({ ...ticket, state }));
  }

  async addLabels(
    externalId: string,
    labels: string[],
  ): Promise<Result<ExternalTicket, ProviderError>> {
    return this.update(externalId, (ticket) => ({
      ...ticket,
      labels: unique([...ticket.labels, ...labels]),
    }));
  }

  async removeLabel(
    externalId: string,
    label: string,
  ): Promise<Result<ExternalTicket, ProviderError>> {
    return this.update(externalId, (ticket) => ({
      ...ticket,
      labels: ticket.labels.filter((existing) => existing !== label),
    }));
  }

  private update(
    externalId: string,
    change: (ticket: ExternalTicket) => ExternalTicket,
  ): Result<ExternalTicket, ProviderError> {
    const ticket = this.tickets.get(externalId);
    if (!ticket) return err(notFound(externalId));
    const updated = change(ticket);
    this.tickets.set(externalId, updated);
    return ok(updated);
  }
}

const unique = (values: string[]): string[] => [...new Set(values)];

const notFound = (externalId: string): ProviderError =>
  providerError("not_found", `ticket ${externalId} introuvable`);
