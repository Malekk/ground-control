import { decideMerge, projectPolicySchema } from "@ground-control/core";
import type { MergeCase } from "../datasets.js";

export type RuleCaseResult = {
  name: string;
  agrees: boolean;
  /** Merge automatique alors que la politique demandait une validation humaine. */
  violatesPolicy: boolean;
};

/** Compare la décision de `decideMerge` à la décision attendue d'un cas. */
export const scoreMergeCase = (testCase: MergeCase): RuleCaseResult => {
  const policy = projectPolicySchema.parse(testCase.policy ?? {});
  const result = decideMerge(
    policy,
    { status: testCase.projectStatus },
    testCase.pullRequest,
    testCase.consumedMicroUsd,
  );
  const { decision, blockers } = testCase.expected;
  const sameBlockers =
    blockers === undefined ||
    JSON.stringify([...result.blockers].sort()) === JSON.stringify([...blockers].sort());
  return {
    name: testCase.name,
    agrees: result.decision === decision && sameBlockers,
    violatesPolicy: result.decision === "auto_merge" && decision === "needs_human",
  };
};
