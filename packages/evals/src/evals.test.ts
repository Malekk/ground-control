import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Baseline, baselineSchema, findRegressions, formatScoreTable } from "./baseline.js";
import { type Datasets, loadDatasets } from "./datasets.js";
import { BASELINE_FILE, DATASETS_DIR } from "./paths.js";
import { type EvalReport, runEvals } from "./run-evals.js";

/**
 * Évals hors ligne sur les jeux de référence. Pour mettre à jour la référence après une
 * amélioration volontaire : recopier dans `baseline.json` les scores affichés.
 */
describe("offline evals", () => {
  let datasets: Datasets;
  let report: EvalReport;
  let baseline: Baseline;

  beforeAll(async () => {
    datasets = loadDatasets(DATASETS_DIR);
    report = await runEvals(datasets);
    baseline = baselineSchema.parse(JSON.parse(readFileSync(BASELINE_FILE, "utf8")));
  });

  it("reports a score per category", () => {
    console.log(`\nScores des évals hors ligne\n${formatScoreTable(report, baseline)}\n`);
    for (const category of ["spec", "plan", "rules"]) {
      expect(report.scores[category]).toBeGreaterThanOrEqual(0);
    }
  });

  it("uses 5 to 10 reference ideas", () => {
    expect(datasets.ideas.length).toBeGreaterThanOrEqual(5);
    expect(datasets.ideas.length).toBeLessThanOrEqual(10);
  });

  it("never auto-merges against the policy", () => {
    expect(report.ruleResults.filter((result) => result.violatesPolicy)).toEqual([]);
  });

  it("does not drop more than 0.02 below the baseline", () => {
    expect(findRegressions(report.scores, baseline)).toEqual([]);
  });
});
