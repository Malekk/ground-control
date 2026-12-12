import { type MicroUsd, usdToMicroUsd } from "../domain/common.js";
import type { ProjectPolicy } from "../domain/policy.js";
import { err, ok, type Result } from "../result.js";

/** Estimation forfaitaire d'une exécution d'agent : 2 USD (D-015). */
export const AGENT_RUN_ESTIMATE_MICRO_USD: MicroUsd = usdToMicroUsd(2);

/** Seuil d'alerte : 80 % du plafond (D-015). */
const ALERT_NUMERATOR = 4;
const ALERT_DENOMINATOR = 5;

export type BudgetStatus = {
  level: "ok" | "alert";
  budgetMicroUsd: MicroUsd;
  /** Consommé + estimation. */
  projectedMicroUsd: MicroUsd;
};

export type BudgetError = {
  code: "budget_exceeded";
  message: string;
  budgetMicroUsd: MicroUsd;
  projectedMicroUsd: MicroUsd;
};

/**
 * Vérifie qu'une dépense reste sous le plafond mensuel (D-015). Refus si le plafond est
 * déjà atteint, ou si `consommé + estimation` le dépasse. Montants en micro-dollars entiers.
 */
export const checkBudget = (
  policy: Pick<ProjectPolicy, "monthlyBudgetUsd">,
  consumedMicroUsd: MicroUsd,
  estimateMicroUsd: MicroUsd = AGENT_RUN_ESTIMATE_MICRO_USD,
): Result<BudgetStatus, BudgetError> => {
  const budgetMicroUsd = usdToMicroUsd(policy.monthlyBudgetUsd);
  const projectedMicroUsd = consumedMicroUsd + estimateMicroUsd;
  if (consumedMicroUsd >= budgetMicroUsd || projectedMicroUsd > budgetMicroUsd) {
    return err({
      code: "budget_exceeded",
      message: `plafond mensuel de ${policy.monthlyBudgetUsd} USD atteint ou dépassé`,
      budgetMicroUsd,
      projectedMicroUsd,
    });
  }
  const alert = projectedMicroUsd * ALERT_DENOMINATOR >= budgetMicroUsd * ALERT_NUMERATOR;
  return ok({ level: alert ? "alert" : "ok", budgetMicroUsd, projectedMicroUsd });
};
