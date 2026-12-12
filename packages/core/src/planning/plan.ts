import { z } from "zod";
import { riskLevelSchema } from "../domain/common.js";

/**
 * Règles de découpage (D-009) : tickets courts, un objectif chacun, PR cible < 400 lignes.
 * Elles sont imposées par le schéma, donc aussi communiquées au modèle.
 */
export const PLAN_LIMITS = {
  maxTickets: 30,
  maxTitleLength: 80,
  maxAcceptanceCriteria: 6,
  maxFiles: 15,
  targetChangedLines: 400,
} as const;

/** Clé locale d'un ticket dans un plan (ex. « T1 »), utilisée pour les dépendances. */
export const plannedTicketKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,20}$/, "clé attendue : lettres, chiffres, - ou _");
export type PlannedTicketKey = z.infer<typeof plannedTicketKeySchema>;

const nonEmptyText = z.string().trim().min(1);

/** Ticket proposé par le planificateur, avant sa création chez le fournisseur. */
export const plannedTicketSchema = z.object({
  key: plannedTicketKeySchema,
  title: nonEmptyText.max(PLAN_LIMITS.maxTitleLength),
  description: nonEmptyText,
  acceptanceCriteria: z.array(nonEmptyText).min(1).max(PLAN_LIMITS.maxAcceptanceCriteria),
  dependsOn: z.array(plannedTicketKeySchema),
  risk: riskLevelSchema,
  files: z.array(nonEmptyText).max(PLAN_LIMITS.maxFiles),
});
export type PlannedTicket = z.infer<typeof plannedTicketSchema>;

export const ticketPlanSchema = z.object({
  tickets: z.array(plannedTicketSchema).min(1).max(PLAN_LIMITS.maxTickets),
});
export type TicketPlan = z.infer<typeof ticketPlanSchema>;
