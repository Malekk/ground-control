import { describe, expect, it } from "vitest";
import type { TicketStatus } from "../domain/ticket.js";
import { computeExecutionOrder, computeExecutionWaves, isRunnable } from "./execution-order.js";

describe("computeExecutionOrder", () => {
  it("places each ticket after its dependencies", () => {
    const result = computeExecutionOrder([
      { key: "C", dependsOn: ["A", "B"] },
      { key: "B", dependsOn: ["A"] },
      { key: "A", dependsOn: [] },
    ]);
    expect(result).toEqual({ ok: true, order: ["A", "B", "C"] });
  });

  it("keeps the plan order for ties", () => {
    const result = computeExecutionOrder([
      { key: "T2", dependsOn: [] },
      { key: "T1", dependsOn: [] },
      { key: "T3", dependsOn: ["T1"] },
    ]);
    expect(result).toEqual({ ok: true, order: ["T2", "T1", "T3"] });
  });

  it("names a cycle that starts and ends with the same key", () => {
    const result = computeExecutionOrder([
      { key: "A", dependsOn: [] },
      { key: "E", dependsOn: ["B"] },
      { key: "B", dependsOn: ["D"] },
      { key: "C", dependsOn: ["B"] },
      { key: "D", dependsOn: ["C", "A"] },
    ]);
    expect(result).toEqual({ ok: false, cycle: ["B", "D", "C", "B"] });
  });

  it("reports a self-dependency as a cycle", () => {
    expect(computeExecutionOrder([{ key: "T1", dependsOn: ["T1"] }])).toEqual({
      ok: false,
      cycle: ["T1", "T1"],
    });
  });

  it("handles an empty graph", () => {
    expect(computeExecutionOrder([])).toEqual({ ok: true, order: [] });
  });
});

describe("computeExecutionWaves", () => {
  it("groups a diamond into three waves", () => {
    const nodes = [
      { key: "T1", dependsOn: [] },
      { key: "T2", dependsOn: ["T1"] },
      { key: "T3", dependsOn: ["T1"] },
      { key: "T4", dependsOn: ["T2", "T3"] },
      { key: "T5", dependsOn: [] },
    ];
    const order = computeExecutionOrder(nodes);
    if (!order.ok) throw new Error("unexpected cycle");
    expect(computeExecutionWaves(nodes, order.order)).toEqual([["T1", "T5"], ["T2", "T3"], ["T4"]]);
  });
});

describe("isRunnable", () => {
  const statuses = new Map<string, TicketStatus>([
    ["T1", "done"],
    ["T2", "in_review"],
  ]);

  it("is true without dependencies or when all are done", () => {
    expect(isRunnable({ dependsOn: [] }, statuses)).toBe(true);
    expect(isRunnable({ dependsOn: ["T1"] }, statuses)).toBe(true);
  });

  it("is false when a dependency is not done or unknown", () => {
    expect(isRunnable({ dependsOn: ["T1", "T2"] }, statuses)).toBe(false);
    expect(isRunnable({ dependsOn: ["T9"] }, statuses)).toBe(false);
  });
});
