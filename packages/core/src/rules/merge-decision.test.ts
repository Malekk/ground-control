import { describe, expect, it } from "vitest";
import { defaultProjectPolicy, type ProjectPolicy, projectPolicySchema } from "../domain/policy.js";
import { decideMerge, type MergeBlocker, type MergeCandidate } from "./merge-decision.js";

const enabledPolicy: ProjectPolicy = {
  ...defaultProjectPolicy(),
  autoMerge: { enabled: true, levels: ["low"] },
};
const active = { status: "active" as const };
const safePr: MergeCandidate = {
  ticketRisk: "low",
  checks: "success",
  baseBranchProtected: true,
  changedFiles: ["src/feature.ts"],
  changedLines: 80,
};

type Case = {
  name: string;
  policy?: ProjectPolicy;
  project?: { status: "active" | "paused" };
  pr?: Partial<MergeCandidate>;
  consumedMicroUsd?: number;
  blockers: MergeBlocker[];
};

const cases: Case[] = [
  { name: "everything safe", blockers: [] },
  {
    name: "auto-merge disabled",
    policy: defaultProjectPolicy(),
    blockers: ["auto_merge_disabled"],
  },
  { name: "project paused", project: { status: "paused" }, blockers: ["project_paused"] },
  { name: "budget exceeded", consumedMicroUsd: 20_000_000, blockers: ["budget_exceeded"] },
  { name: "CI failing", pr: { checks: "failure" }, blockers: ["ci_not_green"] },
  { name: "CI pending", pr: { checks: "pending" }, blockers: ["ci_not_green"] },
  { name: "no CI", pr: { checks: "none" }, blockers: ["ci_not_green"] },
  {
    name: "branch not protected",
    pr: { baseBranchProtected: false },
    blockers: ["branch_not_protected"],
  },
  {
    name: "forbidden path",
    pr: { changedFiles: ["src/a.ts", ".github/workflows/ci.yml"] },
    blockers: ["forbidden_path", "risk_not_allowed"],
  },
  { name: "medium ticket risk", pr: { ticketRisk: "medium" }, blockers: ["risk_not_allowed"] },
  { name: "large PR", pr: { changedLines: 401 }, blockers: ["risk_not_allowed"] },
  {
    name: "medium allowed by policy",
    policy: { ...enabledPolicy, autoMerge: { enabled: true, levels: ["low", "medium"] } },
    pr: { ticketRisk: "medium" },
    blockers: [],
  },
  { name: "high ticket risk", pr: { ticketRisk: "high" }, blockers: ["risk_not_allowed"] },
];

describe("decideMerge", () => {
  it.each(cases)("$name", ({ policy, project, pr, consumedMicroUsd, blockers }) => {
    const result = decideMerge(
      policy ?? enabledPolicy,
      project ?? active,
      { ...safePr, ...pr },
      consumedMicroUsd ?? 0,
    );
    expect(result.blockers).toEqual(blockers);
    expect(result.decision).toBe(blockers.length === 0 ? "auto_merge" : "needs_human");
    expect(result.reason.length).toBeGreaterThan(0);
  });

  it("reports the forbidden paths touched and a high effective risk", () => {
    const result = decideMerge(
      enabledPolicy,
      active,
      { ...safePr, changedFiles: ["CODEOWNERS"] },
      0,
    );
    expect(result).toMatchObject({ risk: "high", forbiddenPathsTouched: ["CODEOWNERS"] });
  });

  it("lists every missing condition", () => {
    const result = decideMerge(
      defaultProjectPolicy(),
      { status: "paused" },
      { ...safePr, checks: "failure", baseBranchProtected: false },
      0,
    );
    expect(result.blockers).toEqual([
      "auto_merge_disabled",
      "project_paused",
      "ci_not_green",
      "branch_not_protected",
    ]);
  });

  it("refuses high in autoMerge.levels at the schema level", () => {
    const parsed = projectPolicySchema.safeParse({
      autoMerge: { enabled: true, levels: ["high"] },
    });
    expect(parsed.success).toBe(false);
  });
});
