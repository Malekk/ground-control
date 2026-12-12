import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { baselineSchema, findRegressions, formatScoreTable } from "./baseline.js";
import { loadDatasets } from "./datasets.js";
import { BASELINE_FILE } from "./paths.js";
import { runEvals } from "./run-evals.js";

const DEGRADED_DIR = fileURLToPath(new URL("../test-fixtures/degraded", import.meta.url));

describe("findRegressions", () => {
  const baseline = { spec: 0.9, plan: 0.8 };

  it("tolerates a drop of 0.02", () => {
    expect(findRegressions({ spec: 0.88, plan: 0.8 }, baseline)).toEqual([]);
  });

  it("reports a drop of more than 0.02 and missing metrics", () => {
    expect(findRegressions({ spec: 0.87 }, baseline)).toEqual([
      { metric: "spec", baseline: 0.9, actual: 0.87 },
      { metric: "plan", baseline: 0.8, actual: 0 },
    ]);
  });

  it("ignores improvements", () => {
    expect(findRegressions({ spec: 1, plan: 1 }, baseline)).toEqual([]);
  });
});

describe("baseline mechanism with a degraded fixture", () => {
  it("fails on every category when outputs get worse", async () => {
    const baseline = baselineSchema.parse(JSON.parse(readFileSync(BASELINE_FILE, "utf8")));
    const report = await runEvals(loadDatasets(DEGRADED_DIR));
    const regressed = findRegressions(report.scores, baseline).map((r) => r.metric);
    expect(regressed).toEqual(expect.arrayContaining(["spec", "plan", "rules"]));
    expect(report.ruleResults[0]).toMatchObject({ agrees: false, violatesPolicy: false });
  });

  it("formats a comparison table per provider", async () => {
    const report = await runEvals(loadDatasets(DEGRADED_DIR));
    const table = formatScoreTable(report, { spec: 1 });
    expect(table.split("\n")[0]).toBe("| Métrique | Score | Référence | anthropic |");
    expect(table).toContain("| spec | 0.00 | 1.00 | 0.00 |");
  });
});
