import type { Ticket } from "../domain/ticket.js";
import { renderTicketBody } from "./create-tickets.js";
import type { ValidatedPlan } from "./validate-plan.js";

/** Ligne `tickets` d'un plan brouillon : pas encore créée chez le fournisseur (D-009). */
export type DraftTicket = Pick<
  Ticket,
  | "title"
  | "body"
  | "status"
  | "risk"
  | "acceptanceCriteria"
  | "dependsOn"
  | "files"
  | "position"
  | "planKey"
  | "externalId"
  | "externalUrl"
>;

/** Convertit un plan validé en lignes brouillon, dans l'ordre d'exécution. */
export const toDraftTickets = (plan: ValidatedPlan): DraftTicket[] => {
  const byKey = new Map(plan.tickets.map((ticket) => [ticket.key, ticket]));
  return plan.executionOrder.flatMap((key, position) => {
    const ticket = byKey.get(key);
    if (!ticket) return [];
    return [
      {
        title: ticket.title,
        body: renderTicketBody(ticket, []),
        status: "todo",
        risk: ticket.risk,
        acceptanceCriteria: ticket.acceptanceCriteria,
        dependsOn: ticket.dependsOn,
        files: ticket.files,
        position,
        planKey: ticket.key,
        externalId: null,
        externalUrl: null,
      },
    ];
  });
};
