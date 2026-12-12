import { z } from "zod";
import { idSchema, riskLevelSchema } from "./common.js";

/** Statuts alignés sur l'enum `ticket_status` de la base (correspondance GitHub : D-020). */
export const ticketStatusSchema = z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]);
export type TicketStatus = z.infer<typeof ticketStatusSchema>;

export const ticketSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  specId: idSchema.nullable(),
  title: z.string().trim().min(1),
  body: z.string(),
  status: ticketStatusSchema,
  risk: riskLevelSchema,
  acceptanceCriteria: z.array(z.string()),
  /** Clés de plan (`planKey`) des tickets dont celui-ci dépend. */
  dependsOn: z.array(z.string()),
  files: z.array(z.string()),
  /** Position dans l'ordre d'exécution du plan. */
  position: z.number().int().nonnegative(),
  /** Clé locale au plan (ex. « T1 », D-009). */
  planKey: z.string().nullable(),
  /** Identifiant chez le fournisseur ; absent tant que le ticket n'est pas créé (D-009). */
  externalId: z.string().nullable(),
  externalUrl: z.url().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Ticket = z.infer<typeof ticketSchema>;

/** Un ticket n'existe chez le fournisseur que s'il a un identifiant externe (D-009). */
export const isCreatedAtProvider = (ticket: Pick<Ticket, "externalId">): boolean =>
  ticket.externalId !== null;
