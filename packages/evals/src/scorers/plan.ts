import {
  DEFAULT_FORBIDDEN_PATHS,
  findMatchingPaths,
  PLAN_LIMITS,
  validatePlan,
} from "@ground-control/core";
import { z } from "zod";
import { mean } from "./text.js";

export type PlanScores = { graph: number; criteria: number; size: number; risk: number };

/** Lecture tolérante d'un plan, pour noter ticket par ticket même un plan invalide. */
const loosePlanSchema = z.object({
  tickets: z.array(
    z.object({
      title: z.string().catch(""),
      acceptanceCriteria: z.array(z.unknown()).catch([]),
      files: z.array(z.string()).catch([]),
      risk: z.string().catch(""),
    }),
  ),
});
type LooseTicket = z.infer<typeof loosePlanSchema>["tickets"][number];

const hasValidCriteria = (ticket: LooseTicket): boolean =>
  ticket.acceptanceCriteria.length >= 1 &&
  ticket.acceptanceCriteria.length <= PLAN_LIMITS.maxAcceptanceCriteria &&
  ticket.acceptanceCriteria.every((c) => typeof c === "string" && c.trim().length > 0);

const hasReasonableSize = (ticket: LooseTicket): boolean =>
  ticket.title.trim().length > 0 &&
  ticket.title.length <= PLAN_LIMITS.maxTitleLength &&
  ticket.files.length <= PLAN_LIMITS.maxFiles;

/** Un ticket qui touche un chemin interdit doit être `high` (D-010, D-012). */
const hasCoherentRisk = (ticket: LooseTicket): boolean =>
  findMatchingPaths(DEFAULT_FORBIDDEN_PATHS, ticket.files).length === 0 || ticket.risk === "high";

/**
 * Notes d'un plan : graphe valide (schéma, dépendances, aucun cycle : 0 ou 1), puis part des
 * tickets avec des critères de fin conformes, une taille raisonnable et un risque cohérent.
 */
export const scorePlan = (raw: unknown): PlanScores => {
  const loose = loosePlanSchema.safeParse(raw);
  if (!loose.success || loose.data.tickets.length === 0) {
    return { graph: 0, criteria: 0, size: 0, risk: 0 };
  }
  const tickets = loose.data.tickets;
  const ratio = (check: (ticket: LooseTicket) => boolean) =>
    mean(tickets.map((ticket) => (check(ticket) ? 1 : 0)));
  return {
    graph: validatePlan(raw).ok ? 1 : 0,
    criteria: ratio(hasValidCriteria),
    size: ratio(hasReasonableSize),
    risk: ratio(hasCoherentRisk),
  };
};
