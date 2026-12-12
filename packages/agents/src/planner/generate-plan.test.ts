import { providerError, type SpecContent } from "@ground-control/core";
import { FakeLLMProvider } from "@ground-control/core/testing";
import { describe, expect, it } from "vitest";
import { generatePlan, MAX_PLAN_ATTEMPTS } from "./generate-plan.js";
import { PLANNER_SYSTEM_PROMPT } from "./prompt.js";

const spec: SpecContent = {
  title: "Todo",
  summary: "Une liste de tâches.",
  goals: ["Créer une tâche vite"],
  features: [{ id: "F1", title: "Créer", description: "Créer une tâche", priority: "must" }],
  constraints: [],
  stack: [],
  outOfScope: [],
  openQuestions: [],
};

const ticket = (key: string, dependsOn: string[] = []) => ({
  key,
  title: `Ticket ${key}`,
  description: "Description",
  acceptanceCriteria: ["Un test passe"],
  dependsOn,
  risk: "low",
  files: [],
});
const usage = { inputTokens: 100, outputTokens: 50, costMicroUsd: 1200 };

describe("generatePlan", () => {
  it("returns a validated plan with its execution order and usage", async () => {
    const llm = new FakeLLMProvider([
      { kind: "object", object: { tickets: [ticket("T2", ["T1"]), ticket("T1")] }, usage },
    ]);
    const result = await generatePlan(llm, spec);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.plan.executionOrder).toEqual(["T1", "T2"]);
    expect(result.value.usages).toEqual([usage]);
    expect(llm.calls[0]?.request.system).toBe(PLANNER_SYSTEM_PROMPT);
    expect(llm.calls[0]?.request.messages[0]?.content).toContain('"title": "Todo"');
  });

  it("sends the cycle back to the model once, then accepts the fixed plan", async () => {
    const llm = new FakeLLMProvider([
      { kind: "object", object: { tickets: [ticket("T1", ["T2"]), ticket("T2", ["T1"])] } },
      { kind: "object", object: { tickets: [ticket("T1"), ticket("T2", ["T1"])] } },
    ]);
    const result = await generatePlan(llm, spec);
    expect(result.ok).toBe(true);
    const retry = llm.calls[1]?.request.messages.at(-1)?.content;
    expect(retry).toContain("dépendance circulaire : T1 → T2 → T1");
  });

  it("refuses the plan after the maximum number of attempts", async () => {
    const cyclic = { tickets: [ticket("T1", ["T1"])] };
    const llm = new FakeLLMProvider(
      Array.from({ length: MAX_PLAN_ATTEMPTS }, () => ({
        kind: "object" as const,
        object: cyclic,
      })),
    );
    const result = await generatePlan(llm, spec);
    expect(result.ok === false && result.error).toMatchObject({
      code: "invalid_plan",
      cause: { code: "dependency_cycle", cycle: ["T1", "T1"] },
    });
    expect(llm.calls).toHaveLength(MAX_PLAN_ATTEMPTS);
  });

  it("retries when the output does not match the schema", async () => {
    const llm = new FakeLLMProvider([
      { kind: "object", object: { tickets: [] } },
      { kind: "object", object: { tickets: [ticket("T1")] } },
    ]);
    const result = await generatePlan(llm, spec);
    expect(result.ok).toBe(true);
    expect(llm.calls[1]?.request.messages.at(-1)?.content).toContain("ne respecte pas le schéma");
  });

  it("refuses a model without tool calls (D-016)", async () => {
    const llm = new FakeLLMProvider([], {
      provider: "deepseek",
      modelId: "deepseek-reasoner",
      capabilities: { toolCalls: false, structuredOutput: true },
    });
    const result = await generatePlan(llm, spec);
    expect(result.ok === false && result.error.code).toBe("model_lacks_tools");
    expect(llm.calls).toHaveLength(0);
  });

  it("returns provider errors without retrying", async () => {
    const llm = new FakeLLMProvider([
      { kind: "error", error: providerError("unauthorized", "clé refusée") },
    ]);
    const result = await generatePlan(llm, spec);
    expect(result.ok === false && result.error).toMatchObject({
      code: "llm_error",
      cause: { code: "unauthorized" },
    });
  });
});
