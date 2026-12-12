import { describe, expect, it } from "vitest";
import { plannedTicket } from "./fixtures.test-helpers.js";
import { PLAN_LIMITS } from "./plan.js";
import { validatePlan } from "./validate-plan.js";

const keys = (count: number): string[] => Array.from({ length: count }, (_, i) => `T${i + 1}`);

describe("validatePlan", () => {
  it("accepts a single isolated ticket", () => {
    const result = validatePlan({ tickets: [plannedTicket("T1")] });
    expect(result.ok && [result.value.executionOrder, result.value.waves]).toEqual([
      ["T1"],
      [["T1"]],
    ]);
  });

  it("returns a deterministic execution order", () => {
    const input = {
      tickets: [
        plannedTicket("T3", ["T1", "T2"]),
        plannedTicket("T2", ["T1"]),
        plannedTicket("T1"),
      ],
    };
    const first = validatePlan(input);
    const second = validatePlan(structuredClone(input));
    expect(first.ok && first.value.executionOrder).toEqual(["T1", "T2", "T3"]);
    expect(second.ok && second.value.executionOrder).toEqual(["T1", "T2", "T3"]);
  });

  it("accepts a chain of 30 tickets and refuses 31", () => {
    const chain = (count: number) =>
      keys(count).map((key, i) => plannedTicket(key, i === 0 ? [] : [`T${i}`]));
    const thirty = validatePlan({ tickets: chain(PLAN_LIMITS.maxTickets) });
    expect(thirty.ok && thirty.value.executionOrder).toEqual(keys(30));
    expect(thirty.ok && thirty.value.waves).toHaveLength(30);
    const thirtyOne = validatePlan({ tickets: chain(PLAN_LIMITS.maxTickets + 1) });
    expect(thirtyOne.ok === false && thirtyOne.error.code).toBe("invalid_plan_schema");
  });

  it("rejects a plan that does not match the schema", () => {
    for (const ticket of [
      plannedTicket("T1", [], { acceptanceCriteria: [] }),
      plannedTicket("T1", [], { acceptanceCriteria: keys(PLAN_LIMITS.maxAcceptanceCriteria + 1) }),
      plannedTicket("T1", [], { title: "x".repeat(PLAN_LIMITS.maxTitleLength + 1) }),
      plannedTicket("T1", [], { files: keys(PLAN_LIMITS.maxFiles + 1) }),
      plannedTicket("T1", [], { risk: "extreme" as never }),
    ]) {
      const result = validatePlan({ tickets: [ticket] });
      expect(result.ok === false && result.error.code).toBe("invalid_plan_schema");
    }
    const empty = validatePlan({ tickets: [] });
    expect(empty.ok === false && empty.error.code).toBe("invalid_plan_schema");
    const notAPlan = validatePlan("not a plan");
    expect(notAPlan.ok === false && notAPlan.error.code).toBe("invalid_plan_schema");
  });

  it("refuses a duplicate key", () => {
    const result = validatePlan({ tickets: [plannedTicket("T1"), plannedTicket("T1")] });
    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "duplicate_key", key: "T1" }),
    });
  });

  it("refuses an unknown dependency with unknown_dependency", () => {
    const result = validatePlan({ tickets: [plannedTicket("T1"), plannedTicket("T2", ["T9"])] });
    expect(result).toEqual({
      ok: false,
      error: {
        code: "unknown_dependency",
        message: "le ticket T2 dépend de T9, qui n'existe pas",
        key: "T2",
        dependency: "T9",
      },
    });
  });

  it("refuses a cycle with dependency_cycle and names it", () => {
    const result = validatePlan({
      tickets: [
        plannedTicket("T1", ["T3"]),
        plannedTicket("T2", ["T1"]),
        plannedTicket("T3", ["T2"]),
      ],
    });
    expect(result).toEqual({
      ok: false,
      error: {
        code: "dependency_cycle",
        message: "dépendance circulaire : T1 → T3 → T2 → T1",
        cycle: ["T1", "T3", "T2", "T1"],
      },
    });
  });

  it("refuses a self-dependency with dependency_cycle", () => {
    const result = validatePlan({ tickets: [plannedTicket("T1", ["T1"])] });
    expect(result.ok === false && result.error).toMatchObject({
      code: "dependency_cycle",
      cycle: ["T1", "T1"],
    });
  });
});
