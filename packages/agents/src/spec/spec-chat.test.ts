import { approveSpec, type SpecContent, type SpecDependencies } from "@ground-control/core";
import { FakeEventLog, FakeLLMProvider, FakeSpecRepository } from "@ground-control/core/testing";
import { describe, expect, it } from "vitest";
import { runSpecChatTurn } from "./spec-chat.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const spec = (overrides: Partial<SpecContent> = {}): SpecContent => ({
  title: "Todo",
  summary: "Une liste de tâches pour indépendants.",
  goals: ["Créer une tâche vite"],
  features: [{ id: "F1", title: "Créer", description: "Créer une tâche", priority: "must" }],
  constraints: [],
  stack: [],
  outOfScope: [],
  openQuestions: [],
  ...overrides,
});
const updateCall = (input: unknown) => ({
  kind: "text" as const,
  text: "J'ai mis à jour la spec.",
  toolCalls: [{ toolName: "updateSpec", input }],
});
const setup = (): SpecDependencies & { specs: FakeSpecRepository; events: FakeEventLog } => ({
  specs: new FakeSpecRepository(),
  events: new FakeEventLog(),
});

describe("runSpecChatTurn", () => {
  it("turns a pasted idea into spec version 1, then version 2", async () => {
    const deps = setup();
    const llm = new FakeLLMProvider([updateCall(spec()), updateCall(spec({ title: "Todo v2" }))]);
    const first = await runSpecChatTurn(llm, deps, {
      projectId,
      userMessage: "Une appli de tâches",
    });
    const second = await runSpecChatTurn(llm, deps, { projectId, userMessage: "Renomme-la" });
    expect(first.ok && first.value.createdVersions.map((s) => s.version)).toEqual([1]);
    expect(second.ok && second.value.createdVersions.map((s) => s.version)).toEqual([2]);
    expect(llm.calls[1]?.request.messages[0]?.content).toContain("version 1");
    expect(deps.events.all.map((e) => e.actorType)).toEqual(["agent", "agent"]);
  });

  it("rejects a non-conforming updateSpec input with spec_invalid", async () => {
    const deps = setup();
    const llm = new FakeLLMProvider([updateCall({ title: "incomplète" })]);
    const result = await runSpecChatTurn(llm, deps, { projectId, userMessage: "idée" });
    expect(result.ok && result.value.rejectedUpdates.map((e) => e.code)).toEqual(["spec_invalid"]);
    expect(deps.specs.all).toHaveLength(0);
  });

  it("cannot modify an approved spec", async () => {
    const deps = setup();
    const llm = new FakeLLMProvider([updateCall(spec()), updateCall(spec({ title: "Autre" }))]);
    await runSpecChatTurn(llm, deps, { projectId, userMessage: "idée" });
    await approveSpec(deps, {
      projectId,
      version: 1,
      actor: { actorType: "human", actorId: "u1" },
    });
    const result = await runSpecChatTurn(llm, deps, { projectId, userMessage: "change" });
    expect(result.ok && result.value.rejectedUpdates.map((e) => e.code)).toEqual(["spec_locked"]);
  });

  it("returns the reply without creating a version when no tool is called", async () => {
    const deps = setup();
    const llm = new FakeLLMProvider([{ kind: "text", text: "Quel est ton public ?" }]);
    const result = await runSpecChatTurn(llm, deps, { projectId, userMessage: "idée" });
    expect(result.ok && result.value).toMatchObject({
      reply: "Quel est ton public ?",
      createdVersions: [],
    });
  });

  it("refuses a model without tool calls", async () => {
    const llm = new FakeLLMProvider([], {
      provider: "deepseek",
      modelId: "deepseek-reasoner",
      capabilities: { toolCalls: false, structuredOutput: true },
    });
    const result = await runSpecChatTurn(llm, setup(), { projectId, userMessage: "idée" });
    expect(result.ok === false && result.error.code).toBe("model_lacks_tools");
  });
});
