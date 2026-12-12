import { describe, expect, it } from "vitest";
import { AGENT_RUN_ESTIMATE_MICRO_USD, checkBudget } from "./budget.js";

const policy = { monthlyBudgetUsd: 20 };
const usd = (amount: number) => amount * 1_000_000;

describe("checkBudget", () => {
  it("uses a 2 USD flat estimate per agent run", () => {
    expect(AGENT_RUN_ESTIMATE_MICRO_USD).toBe(2_000_000);
  });

  it.each([
    [0, "ok"],
    [usd(13.99), "ok"],
    [usd(14), "alert"],
    [usd(18), "alert"],
  ])("consumed %i micro-USD → %s", (consumed, level) => {
    const result = checkBudget(policy, consumed);
    expect(result.ok && result.value.level).toBe(level);
  });

  it.each([
    [usd(18) + 1, "estimate would exceed the cap"],
    [usd(20), "cap reached"],
    [usd(25), "cap exceeded"],
  ])("consumed %i micro-USD → budget_exceeded (%s)", (consumed) => {
    const result = checkBudget(policy, consumed);
    expect(result.ok === false && result.error.code).toBe("budget_exceeded");
  });

  it("refuses a run when the cap reaches exactly with a zero estimate", () => {
    expect(checkBudget(policy, usd(20), 0).ok).toBe(false);
    expect(checkBudget(policy, usd(19), 0).ok).toBe(true);
  });

  it("refuses everything with a zero budget", () => {
    expect(checkBudget({ monthlyBudgetUsd: 0 }, 0, 0).ok).toBe(false);
  });
});
