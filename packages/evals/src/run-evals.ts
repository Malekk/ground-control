import type { Datasets } from "./datasets.js";
import { replayProvider, runPipeline } from "./replay.js";
import { scorePlan } from "./scorers/plan.js";
import { type RuleCaseResult, scoreMergeCase } from "./scorers/rules.js";
import { scoreSpec } from "./scorers/spec.js";
import { mean, round } from "./scorers/text.js";

/** Scores de 0 à 1 par métrique (`spec.coverage`…) et par catégorie (`spec`, `plan`, `rules`). */
export type Scores = Record<string, number>;

export type EvalReport = {
  scores: Scores;
  /** Mêmes métriques, par fournisseur (base du comparatif de #16). */
  byProvider: Record<string, Scores>;
  ruleResults: RuleCaseResult[];
};

type Sample = { provider: string; metrics: Record<string, number> };

const aggregate = (samples: Sample[]): Scores => {
  const keys = [...new Set(samples.flatMap((sample) => Object.keys(sample.metrics)))];
  const scores: Scores = {};
  for (const key of keys) {
    scores[key] = round(mean(samples.map((sample) => sample.metrics[key] ?? 0)));
  }
  for (const category of ["spec", "plan"]) {
    const subs = keys.filter((key) => key.startsWith(`${category}.`));
    scores[category] = round(mean(subs.map((key) => scores[key] ?? 0)));
  }
  return scores;
};

const prefix = (category: string, metrics: Record<string, number>) =>
  Object.fromEntries(Object.entries(metrics).map(([key, value]) => [`${category}.${key}`, value]));

/** Rejoue toutes les sorties enregistrées et calcule les scores, sans réseau ni clé. */
export const runEvals = async (datasets: Datasets): Promise<EvalReport> => {
  const samples: Sample[] = [];
  for (const ideaCase of datasets.ideas) {
    for (const recording of ideaCase.recordings) {
      const outputs = await runPipeline(replayProvider(recording), ideaCase.idea);
      samples.push({
        provider: recording.provider,
        metrics: {
          ...prefix("spec", scoreSpec(outputs.spec, ideaCase.expectedFeatures)),
          ...prefix("plan", scorePlan(outputs.plan)),
        },
      });
    }
  }
  const ruleResults = datasets.mergeCases.map(scoreMergeCase);
  const rules = round(mean(ruleResults.map((result) => (result.agrees ? 1 : 0))));

  const providers = [...new Set(samples.map((sample) => sample.provider))].sort();
  const byProvider = Object.fromEntries(
    providers.map((provider) => [
      provider,
      aggregate(samples.filter((s) => s.provider === provider)),
    ]),
  );
  return { scores: { ...aggregate(samples), rules }, byProvider, ruleResults };
};
