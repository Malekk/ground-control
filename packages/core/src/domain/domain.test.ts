import { describe, expect, it } from "vitest";
import { newEventSchema } from "./event.js";
import { DEFAULT_FORBIDDEN_PATHS, policyRulesSchema } from "./policy.js";
import { specContentSchema } from "./spec.js";

describe("policyRulesSchema", () => {
  it("applies safe defaults", () => {
    expect(policyRulesSchema.parse({})).toEqual({
      autoMergeRiskLevels: ["low"],
      forbiddenPaths: [...DEFAULT_FORBIDDEN_PATHS],
      monthlyCostCapUsd: null,
      commandAllowlist: [],
      paused: false,
    });
  });

  it("rejects an unknown risk level", () => {
    expect(policyRulesSchema.safeParse({ autoMergeRiskLevels: ["none"] }).success).toBe(false);
  });
});

describe("specContentSchema", () => {
  it("requires at least one goal and one feature", () => {
    const base = { summary: "S", constraints: [], stack: [], outOfScope: [] };
    expect(specContentSchema.safeParse({ ...base, goals: [], features: [] }).success).toBe(false);
    expect(
      specContentSchema.safeParse({
        ...base,
        goals: ["G"],
        features: [{ name: "F", description: "D" }],
      }).success,
    ).toBe(true);
  });
});

describe("newEventSchema", () => {
  it("defaults runId to null", () => {
    const parsed = newEventSchema.parse({
      projectId: "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f",
      type: "merge.decided",
      payload: { reason: "risque faible" },
    });
    expect(parsed.runId).toBeNull();
  });
});
