import type { PlannedTicket } from "./plan.js";

/** Fabrique un ticket planifié valide pour les tests. */
export const plannedTicket = (
  key: string,
  dependsOn: string[] = [],
  overrides: Partial<PlannedTicket> = {},
): PlannedTicket => ({
  key,
  title: `Ticket ${key}`,
  description: `Description de ${key}`,
  acceptanceCriteria: [`${key} est livré`],
  dependsOn,
  risk: "low",
  files: [],
  ...overrides,
});
