import { z } from "zod";
import type { EvalReport, Scores } from "./run-evals.js";

/** Baisse tolérée par rapport à la référence (D-027). */
export const MAX_SCORE_DROP = 0.02;

export const baselineSchema = z.record(z.string(), z.number().min(0).max(1));
export type Baseline = z.infer<typeof baselineSchema>;

export type Regression = { metric: string; baseline: number; actual: number };

/** Métriques dont le score a baissé de plus de `tolerance` (une métrique absente vaut 0). */
export const findRegressions = (
  scores: Scores,
  baseline: Baseline,
  tolerance: number = MAX_SCORE_DROP,
): Regression[] =>
  Object.entries(baseline)
    .map(([metric, expected]) => ({ metric, baseline: expected, actual: scores[metric] ?? 0 }))
    .filter(({ baseline: expected, actual }) => expected - actual > tolerance + 1e-9);

/** Tableau Markdown des scores, global puis par fournisseur. */
export const formatScoreTable = (report: EvalReport, baseline: Baseline): string => {
  const providers = Object.keys(report.byProvider);
  const metrics = Object.keys(report.scores).sort();
  const header = `| Métrique | Score | Référence | ${providers.join(" | ")} |`;
  const separator = `|${" --- |".repeat(3 + providers.length)}`;
  const rows = metrics.map((metric) => {
    const perProvider = providers.map((p) => format(report.byProvider[p]?.[metric]));
    return `| ${metric} | ${format(report.scores[metric])} | ${format(baseline[metric])} | ${perProvider.join(" | ")} |`;
  });
  return [header, separator, ...rows].join("\n");
};

const format = (value: number | undefined): string =>
  value === undefined ? "—" : value.toFixed(2);
