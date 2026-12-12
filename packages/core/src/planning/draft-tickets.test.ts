import { describe, expect, it } from "vitest";
import { toDraftTickets } from "./draft-tickets.js";
import { plannedTicket } from "./fixtures.test-helpers.js";
import { validatePlan } from "./validate-plan.js";

describe("toDraftTickets", () => {
  it("produces draft rows without external id, in execution order", () => {
    const plan = validatePlan({
      tickets: [plannedTicket("T2", ["T1"], { risk: "high" }), plannedTicket("T1")],
    });
    if (!plan.ok) throw new Error("invalid fixture");
    const drafts = toDraftTickets(plan.value);
    expect(drafts.map((d) => [d.planKey, d.position, d.externalId])).toEqual([
      ["T1", 0, null],
      ["T2", 1, null],
    ]);
    expect(drafts[1]).toMatchObject({ status: "todo", risk: "high", dependsOn: ["T1"] });
  });
});
