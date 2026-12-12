import type { PlannedTicketKey } from "./plan.js";

/** Erreurs typées du planificateur, au format `{ code, message }` (D-009, D-029). */
export type PlanError =
  | { code: "invalid_plan_schema"; message: string }
  | { code: "duplicate_key"; message: string; key: PlannedTicketKey }
  | {
      code: "unknown_dependency";
      message: string;
      key: PlannedTicketKey;
      dependency: PlannedTicketKey;
    }
  /** `cycle` commence et finit par la même clé (ex. T1 → T2 → T1, ou T1 → T1). */
  | { code: "dependency_cycle"; message: string; cycle: PlannedTicketKey[] };

export type PlanErrorCode = PlanError["code"];

export const planSchemaError = (message: string): PlanError => ({
  code: "invalid_plan_schema",
  message,
});

export const duplicateKeyError = (key: PlannedTicketKey): PlanError => ({
  code: "duplicate_key",
  message: `la clé ${key} est utilisée par plusieurs tickets`,
  key,
});

export const unknownDependencyError = (
  key: PlannedTicketKey,
  dependency: PlannedTicketKey,
): PlanError => ({
  code: "unknown_dependency",
  message: `le ticket ${key} dépend de ${dependency}, qui n'existe pas`,
  key,
  dependency,
});

export const dependencyCycleError = (cycle: PlannedTicketKey[]): PlanError => ({
  code: "dependency_cycle",
  message: `dépendance circulaire : ${cycle.join(" → ")}`,
  cycle,
});
