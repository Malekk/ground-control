import { err, ok, type Result } from "../result.js";
import { computeExecutionOrder, computeExecutionWaves } from "./execution-order.js";
import { type PlannedTicketKey, type TicketPlan, ticketPlanSchema } from "./plan.js";
import {
  dependencyCycleError,
  duplicateKeyError,
  type PlanError,
  planSchemaError,
  unknownDependencyError,
} from "./plan-errors.js";

declare const validatedBrand: unique symbol;

/** Plan conforme au schéma, sans incohérence, avec son ordre d'exécution. */
export type ValidatedPlan = TicketPlan & {
  /** Tri topologique ; ex aequo départagés par l'ordre du plan. */
  readonly executionOrder: PlannedTicketKey[];
  /** Vagues de tickets exécutables en parallèle, dans l'ordre. */
  readonly waves: PlannedTicketKey[][];
  readonly [validatedBrand]: true;
};

/**
 * Valide le schéma puis le graphe d'un plan. Contrôles dans l'ordre : schéma, clés en
 * double, dépendances inconnues, cycles (auto-dépendance comprise). La première erreur
 * trouvée est renvoyée.
 */
export const validatePlan = (input: unknown): Result<ValidatedPlan, PlanError> => {
  const parsed = ticketPlanSchema.safeParse(input);
  if (!parsed.success) return err(planSchemaError(parsed.error.message));
  const plan = parsed.data;

  const referenceError = findReferenceError(plan);
  if (referenceError) return err(referenceError);

  const order = computeExecutionOrder(plan.tickets);
  if (!order.ok) return err(dependencyCycleError(order.cycle));
  const waves = computeExecutionWaves(plan.tickets, order.order);
  return ok({ ...plan, executionOrder: order.order, waves } as ValidatedPlan);
};

const findReferenceError = (plan: TicketPlan): PlanError | undefined => {
  const keys = new Set<PlannedTicketKey>();
  for (const ticket of plan.tickets) {
    if (keys.has(ticket.key)) return duplicateKeyError(ticket.key);
    keys.add(ticket.key);
  }
  for (const ticket of plan.tickets) {
    const unknown = ticket.dependsOn.find((dependency) => !keys.has(dependency));
    if (unknown !== undefined) return unknownDependencyError(ticket.key, unknown);
  }
  return undefined;
};
