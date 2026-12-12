import { z } from "zod";
import { idSchema } from "./common.js";

/** Statuts alignés sur l'enum `ticket_status` de la base. */
export const ticketStatusSchema = z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]);
export type TicketStatus = z.infer<typeof ticketStatusSchema>;

export const ticketSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  specId: idSchema.nullable(),
  title: z.string().trim().min(1),
  body: z.string(),
  status: ticketStatusSchema,
  /** Identifiant chez le fournisseur de tickets (ex. numéro d'issue GitHub). */
  externalId: z.string().nullable(),
  externalUrl: z.url().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Ticket = z.infer<typeof ticketSchema>;
