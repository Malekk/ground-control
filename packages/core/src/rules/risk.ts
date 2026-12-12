import type { RiskLevel } from "../domain/common.js";
import { findMatchingPaths } from "./glob.js";

/** Au-delà de ce nombre de lignes modifiées, une PR est au moins `medium` (D-010). */
export const LARGE_PULL_REQUEST_LINES = 400;

const RISK_ORDER: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };

export const maxRisk = (...levels: RiskLevel[]): RiskLevel =>
  levels.reduce(
    (highest, level) => (RISK_ORDER[level] > RISK_ORDER[highest] ? level : highest),
    "low",
  );

export type PullRequestFootprint = {
  changedFiles: readonly string[];
  /** Lignes ajoutées + supprimées. */
  changedLines: number;
};

/**
 * Risque effectif d'une PR (D-010) : le plus élevé entre le risque du ticket, `medium`
 * au-delà de 400 lignes modifiées, et `high` si un chemin interdit est touché.
 */
export const effectiveRisk = (
  ticketRisk: RiskLevel,
  pr: PullRequestFootprint,
  forbiddenPaths: readonly string[],
): RiskLevel =>
  maxRisk(
    ticketRisk,
    pr.changedLines > LARGE_PULL_REQUEST_LINES ? "medium" : "low",
    findMatchingPaths(forbiddenPaths, pr.changedFiles).length > 0 ? "high" : "low",
  );
