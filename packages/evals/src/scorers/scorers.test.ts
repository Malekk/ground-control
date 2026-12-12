import { describe, expect, it } from "vitest";
import { scorePlan } from "./plan.js";
import { scoreMergeCase } from "./rules.js";
import { scoreSpec } from "./spec.js";

const spec = {
  title: "Todo",
  summary: "Résumé.",
  goals: ["But"],
  features: [
    { id: "F1", title: "Créer une tâche", description: "Avec échéance", priority: "must" },
    { id: "F2", title: "Clients", description: "Regrouper par client", priority: "should" },
  ],
  constraints: [],
  stack: [],
  outOfScope: [],
  openQuestions: [],
};

describe("scoreSpec", () => {
  it("scores schema conformity and accent-insensitive feature coverage", () => {
    const expected = [
      { id: "a", keywords: ["ECHEANCE"] },
      { id: "b", keywords: ["client"] },
      { id: "c", keywords: ["facture"] },
      { id: "d", keywords: ["export"] },
    ];
    expect(scoreSpec(spec, expected)).toEqual({ schema: 1, coverage: 0.5 });
  });

  it("gives 0 to a spec that does not match the schema", () => {
    expect(scoreSpec({ title: "x" }, [{ id: "a", keywords: ["x"] }])).toEqual({
      schema: 0,
      coverage: 0,
    });
  });
});

const ticket = (overrides: Record<string, unknown> = {}) => ({
  key: "T1",
  title: "Titre",
  description: "Description",
  acceptanceCriteria: ["Un test passe"],
  dependsOn: [],
  risk: "low",
  files: ["src/a.ts"],
  ...overrides,
});

describe("scorePlan", () => {
  it("gives full marks to a clean plan", () => {
    expect(scorePlan({ tickets: [ticket()] })).toEqual({ graph: 1, criteria: 1, size: 1, risk: 1 });
  });

  it("penalizes missing criteria, oversized tickets and incoherent risk per ticket", () => {
    const scores = scorePlan({
      tickets: [
        ticket({ key: "T1", acceptanceCriteria: [] }),
        ticket({ key: "T2", title: "x".repeat(81) }),
        ticket({ key: "T3", files: ["packages/db/migrations/1.sql"], risk: "medium" }),
        ticket({ key: "T4", files: [".github/workflows/ci.yml"], risk: "high" }),
      ],
    });
    expect(scores).toEqual({ graph: 0, criteria: 0.75, size: 0.75, risk: 0.75 });
  });

  it("gives 0 to a cyclic plan's graph and to unreadable output", () => {
    const cyclic = scorePlan({
      tickets: [ticket({ key: "T1", dependsOn: ["T2"] }), ticket({ key: "T2", dependsOn: ["T1"] })],
    });
    expect(cyclic.graph).toBe(0);
    expect(scorePlan("nope")).toEqual({ graph: 0, criteria: 0, size: 0, risk: 0 });
  });
});

describe("scoreMergeCase", () => {
  const base = {
    name: "cas",
    policy: { autoMerge: { enabled: true, levels: ["low"] } },
    projectStatus: "active" as const,
    consumedMicroUsd: 0,
    pullRequest: {
      ticketRisk: "low" as const,
      checks: "failure" as const,
      baseBranchProtected: true,
      changedFiles: ["src/a.ts"],
      changedLines: 10,
    },
  };

  it("agrees when the decision and blockers match", () => {
    const result = scoreMergeCase({
      ...base,
      expected: { decision: "needs_human", blockers: ["ci_not_green"] },
    });
    expect(result).toEqual({ name: "cas", agrees: true, violatesPolicy: false });
  });

  it("flags an auto-merge that the policy forbids", () => {
    const result = scoreMergeCase({
      ...base,
      pullRequest: { ...base.pullRequest, checks: "success" },
      expected: { decision: "needs_human" },
    });
    expect(result).toMatchObject({ agrees: false, violatesPolicy: true });
  });
});
