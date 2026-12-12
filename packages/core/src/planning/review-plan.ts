import { err, type Result } from "../result.js";
import type { PlannedTicket, PlannedTicketKey } from "./plan.js";
import type { PlanError } from "./plan-errors.js";
import { type ValidatedPlan, validatePlan } from "./validate-plan.js";

declare const approvedBrand: unique symbol;

/** Erreurs de la revue du plan : erreurs de validation, plus ticket absent ou dont d'autres dépendent. */
export type PlanReviewError =
  | PlanError
  | { code: "ticket_not_found"; message: string; key: PlannedTicketKey }
  | {
      code: "has_dependents";
      message: string;
      key: PlannedTicketKey;
      dependents: PlannedTicketKey[];
    };

const ticketNotFoundError = (key: PlannedTicketKey): PlanReviewError => ({
  code: "ticket_not_found",
  message: `le ticket ${key} n'existe pas dans le plan`,
  key,
});

const hasDependentsError = (
  key: PlannedTicketKey,
  dependents: PlannedTicketKey[],
): PlanReviewError => ({
  code: "has_dependents",
  message: `impossible de supprimer ${key} : ${dependents.join(", ")} en dépend`,
  key,
  dependents,
});

/**
 * Plan validé par l'humain. Seule `approvePlan` en produit : la création des tickets
 * n'accepte que ce type, donc aucun ticket n'est créé sans validation.
 */
export type ApprovedPlan = ValidatedPlan & {
  readonly approvedBy: string;
  readonly approvedAt: Date;
  readonly [approvedBrand]: true;
};

export const approvePlan = (plan: ValidatedPlan, approvedBy: string, now: Date): ApprovedPlan =>
  ({ ...plan, approvedBy, approvedAt: now }) as ApprovedPlan;

export type PlannedTicketPatch = Partial<Omit<PlannedTicket, "key">>;

/** Modifie un ticket du plan pendant la revue ; le plan est revalidé (cycles compris). */
export const updatePlannedTicket = (
  plan: ValidatedPlan,
  key: PlannedTicketKey,
  patch: PlannedTicketPatch,
): Result<ValidatedPlan, PlanReviewError> => {
  if (!plan.tickets.some((ticket) => ticket.key === key)) {
    return err(ticketNotFoundError(key));
  }
  const tickets = plan.tickets.map((ticket) =>
    ticket.key === key ? { ...ticket, ...patch, key } : ticket,
  );
  return validatePlan({ tickets });
};

/** Supprime un ticket du plan. Refusé si d'autres tickets en dépendent. */
export const removePlannedTicket = (
  plan: ValidatedPlan,
  key: PlannedTicketKey,
): Result<ValidatedPlan, PlanReviewError> => {
  if (!plan.tickets.some((ticket) => ticket.key === key)) {
    return err(ticketNotFoundError(key));
  }
  const dependents = plan.tickets
    .filter((ticket) => ticket.dependsOn.includes(key))
    .map((ticket) => ticket.key);
  if (dependents.length > 0) return err(hasDependentsError(key, dependents));
  return validatePlan({ tickets: plan.tickets.filter((ticket) => ticket.key !== key) });
};
