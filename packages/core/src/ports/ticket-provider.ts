import { z } from "zod";
import type { ProviderError } from "../domain/provider-error.js";
import type { Result } from "../result.js";

export const createTicketInputSchema = z.object({
  title: z.string().trim().min(1),
  body: z.string(),
  labels: z.array(z.string().min(1)).default([]),
  assignees: z.array(z.string().min(1)).default([]),
});
export type CreateTicketInput = z.input<typeof createTicketInputSchema>;

export const externalTicketStateSchema = z.enum(["open", "closed"]);
export type ExternalTicketState = z.infer<typeof externalTicketStateSchema>;

/** Ticket tel que vu chez le fournisseur (ex. issue GitHub). */
export const externalTicketSchema = z.object({
  externalId: z.string().min(1),
  url: z.url(),
  title: z.string(),
  body: z.string(),
  state: externalTicketStateSchema,
  labels: z.array(z.string()),
  assignees: z.array(z.string()),
});
export type ExternalTicket = z.infer<typeof externalTicketSchema>;

/**
 * Port vers le gestionnaire de tickets du dépôt produit.
 * Une instance est liée à un seul dépôt (celui du projet).
 */
export interface TicketProvider {
  createTicket(input: CreateTicketInput): Promise<Result<ExternalTicket, ProviderError>>;
  getTicket(externalId: string): Promise<Result<ExternalTicket, ProviderError>>;
  setTicketState(
    externalId: string,
    state: ExternalTicketState,
  ): Promise<Result<ExternalTicket, ProviderError>>;
  /** Ajoute des libellés (ex. `ready`, `needs-human`) ; sans effet s'ils existent déjà. */
  addLabels(externalId: string, labels: string[]): Promise<Result<ExternalTicket, ProviderError>>;
  /** Retire un libellé ; sans effet s'il est absent. */
  removeLabel(externalId: string, label: string): Promise<Result<ExternalTicket, ProviderError>>;
}
