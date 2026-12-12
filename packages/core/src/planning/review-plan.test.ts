import { describe, expect, it } from "vitest";
import { plannedTicket } from "./fixtures.test-helpers.js";
import { approvePlan, removePlannedTicket, updatePlannedTicket } from "./review-plan.js";
import { type ValidatedPlan, validatePlan } from "./validate-plan.js";

const basePlan = (): ValidatedPlan => {
  const result = validatePlan({ tickets: [plannedTicket("T1"), plannedTicket("T2", ["T1"])] });
  if (!result.ok) throw new Error("invalid fixture");
  return result.value;
};

describe("plan review", () => {
  it("updates a ticket and revalidates the plan", () => {
    const result = updatePlannedTicket(basePlan(), "T1", { title: "Nouveau titre", risk: "high" });
    expect(result.ok && result.value.tickets[0]).toMatchObject({
      title: "Nouveau titre",
      risk: "high",
    });
  });

  it("refuses an update that introduces a cycle", () => {
    const result = updatePlannedTicket(basePlan(), "T1", { dependsOn: ["T2"] });
    expect(result.ok === false && result.error.code).toBe("dependency_cycle");
  });

  it("refuses to update or remove an unknown ticket", () => {
    expect(updatePlannedTicket(basePlan(), "T9", {})).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "ticket_not_found", key: "T9" }),
    });
    expect(removePlannedTicket(basePlan(), "T9").ok).toBe(false);
  });

  it("removes a ticket without dependents", () => {
    const result = removePlannedTicket(basePlan(), "T2");
    expect(result.ok && result.value.executionOrder).toEqual(["T1"]);
  });

  it("refuses to remove a ticket other tickets depend on", () => {
    expect(removePlannedTicket(basePlan(), "T1")).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "has_dependents", key: "T1", dependents: ["T2"] }),
    });
  });

  it("refuses to remove the last ticket", () => {
    const single = validatePlan({ tickets: [plannedTicket("T1")] });
    if (!single.ok) throw new Error("invalid fixture");
    expect(removePlannedTicket(single.value, "T1").ok).toBe(false);
  });

  it("records who approved the plan", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const approved = approvePlan(basePlan(), "user-1", now);
    expect(approved).toMatchObject({ approvedBy: "user-1", approvedAt: now });
  });
});
