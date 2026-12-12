import type { MicroUsd, RiskLevel } from "../domain/common.js";
import type { ProjectPolicy } from "../domain/policy.js";
import type { Project } from "../domain/project.js";
import type { ChecksStatus } from "../ports/git-provider.js";
import { checkBudget } from "./budget.js";
import { findMatchingPaths } from "./glob.js";
import { effectiveRisk, type PullRequestFootprint } from "./risk.js";

/** Raisons stables d'une attente de validation humaine (D-011). */
export type MergeBlocker =
  | "auto_merge_disabled"
  | "project_paused"
  | "budget_exceeded"
  | "ci_not_green"
  | "branch_not_protected"
  | "forbidden_path"
  | "risk_not_allowed";

export type MergeCandidate = PullRequestFootprint & {
  ticketRisk: RiskLevel;
  checks: ChecksStatus;
  /** Branche cible protégée (vérifiée par le connecteur GitHub). */
  baseBranchProtected: boolean;
};

export type MergeDecision = {
  decision: "auto_merge" | "needs_human";
  risk: RiskLevel;
  /** Vide si et seulement si `decision` vaut `auto_merge`. */
  blockers: MergeBlocker[];
  forbiddenPathsTouched: string[];
  /** Raison lisible, écrite dans l'événement `merge.decided`. */
  reason: string;
};

const BLOCKER_LABELS: Record<MergeBlocker, string> = {
  auto_merge_disabled: "merge automatique désactivé",
  project_paused: "projet en pause",
  budget_exceeded: "budget mensuel dépassé",
  ci_not_green: "CI non verte",
  branch_not_protected: "branche principale non protégée",
  forbidden_path: "chemin interdit modifié",
  risk_not_allowed: "niveau de risque non autorisé en merge automatique",
};

/**
 * Décide si une PR peut être mergée automatiquement (D-010, D-011). Fonction pure :
 * toutes les conditions sont évaluées et chaque condition manquante est une raison.
 */
export const decideMerge = (
  policy: ProjectPolicy,
  project: Pick<Project, "status">,
  pr: MergeCandidate,
  consumedMicroUsd: MicroUsd,
): MergeDecision => {
  const forbiddenPathsTouched = findMatchingPaths(policy.forbiddenPaths, pr.changedFiles);
  const risk = effectiveRisk(pr.ticketRisk, pr, policy.forbiddenPaths);
  const autoMergeLevels: readonly RiskLevel[] = policy.autoMerge.levels;
  const conditions: [MergeBlocker, boolean][] = [
    ["auto_merge_disabled", !policy.autoMerge.enabled],
    ["project_paused", project.status !== "active"],
    ["budget_exceeded", !checkBudget(policy, consumedMicroUsd, 0).ok],
    ["ci_not_green", pr.checks !== "success"],
    ["branch_not_protected", !pr.baseBranchProtected],
    ["forbidden_path", forbiddenPathsTouched.length > 0],
    ["risk_not_allowed", !autoMergeLevels.includes(risk)],
  ];
  const blockers = conditions.filter(([, blocked]) => blocked).map(([blocker]) => blocker);
  return {
    decision: blockers.length === 0 ? "auto_merge" : "needs_human",
    risk,
    blockers,
    forbiddenPathsTouched,
    reason:
      blockers.length === 0
        ? `merge automatique : risque ${risk}, toutes les conditions sont réunies`
        : blockers.map((blocker) => BLOCKER_LABELS[blocker]).join(" ; "),
  };
};
