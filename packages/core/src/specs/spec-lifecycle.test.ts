import { describe, expect, it } from "vitest";
import type { Actor } from "../domain/event.js";
import type { SpecContent } from "../domain/spec.js";
import { FakeEventLog } from "../testing/fake-event-log.js";
import { FakeLLMProvider } from "../testing/fake-llm-provider.js";
import { FakeSpecRepository } from "../testing/fake-spec-repository.js";
import { approveSpec, openRevision, type SpecDependencies, updateSpec } from "./spec-lifecycle.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const human: Actor = { actorType: "human", actorId: "user-1" };
const agent: Actor = { actorType: "agent", actorId: "chat" };

const content = (overrides: Partial<SpecContent> = {}): SpecContent => ({
  title: "Todo pour indépendants",
  summary: "Une liste de tâches simple pour les indépendants.",
  goals: ["Créer une tâche en moins de 5 secondes"],
  features: [{ id: "F1", title: "Créer", description: "Créer une tâche", priority: "must" }],
  constraints: [],
  stack: [],
  outOfScope: [],
  openQuestions: [],
  ...overrides,
});

let counter = 0;
const setup = () => {
  const specs = new FakeSpecRepository(
    () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
  );
  const events = new FakeEventLog();
  const deps: SpecDependencies = { specs, events };
  return { specs, events, deps };
};

describe("updateSpec", () => {
  it("rejects a fake LLM output that does not match the schema with spec_invalid", async () => {
    const { deps, specs } = setup();
    const llm = new FakeLLMProvider([{ kind: "text", text: "{}" }]);
    const reply = await llm.generateText({ messages: [{ role: "user", content: "idée" }] });
    const output = reply.ok ? JSON.parse(reply.value.text) : null;
    const result = await updateSpec(deps, { projectId, content: output, actor: agent });
    expect(result.ok === false && result.error.code).toBe("spec_invalid");
    expect(specs.all).toHaveLength(0);
  });

  it("creates version N+1 on each update and keeps version N readable", async () => {
    const { deps, specs, events } = setup();
    const first = await updateSpec(deps, { projectId, content: content(), actor: agent });
    const second = await updateSpec(deps, {
      projectId,
      content: content({ title: "Todo v2" }),
      actor: agent,
    });
    expect(first.ok && first.value).toMatchObject({ version: 1, status: "draft" });
    expect(second.ok && second.value).toMatchObject({
      version: 2,
      status: "draft",
      title: "Todo v2",
    });
    const v1 = await specs.findByVersion(projectId, 1);
    expect(v1.ok && v1.value.title).toBe("Todo pour indépendants");
    expect(events.all.map((e) => [e.type, e.actorType])).toEqual([
      ["spec.version_created", "agent"],
      ["spec.version_created", "agent"],
    ]);
  });

  it("refuses to modify an approved spec with spec_locked", async () => {
    const { deps } = setup();
    await updateSpec(deps, { projectId, content: content(), actor: agent });
    await approveSpec(deps, { projectId, version: 1, actor: human });
    const result = await updateSpec(deps, { projectId, content: content(), actor: agent });
    expect(result.ok === false && result.error.code).toBe("spec_locked");
  });
});

describe("approveSpec", () => {
  it("approves a draft and logs spec.approved", async () => {
    const { deps, events } = setup();
    await updateSpec(deps, { projectId, content: content(), actor: agent });
    const result = await approveSpec(deps, { projectId, version: 1, actor: human });
    expect(result.ok && result.value.status).toBe("approved");
    expect(events.all.at(-1)).toMatchObject({
      type: "spec.approved",
      actorType: "human",
      actorId: "user-1",
      payload: { version: 1 },
    });
  });

  it("refuses approval with open questions", async () => {
    const { deps } = setup();
    await updateSpec(deps, {
      projectId,
      content: content({ openQuestions: ["Quel public ?"] }),
      actor: agent,
    });
    const result = await approveSpec(deps, { projectId, version: 1, actor: human });
    expect(result.ok === false && result.error).toMatchObject({
      code: "spec_has_open_questions",
      openQuestions: ["Quel public ?"],
    });
  });

  it("never lets an agent approve", async () => {
    const { deps } = setup();
    await updateSpec(deps, { projectId, content: content(), actor: agent });
    const result = await approveSpec(deps, { projectId, version: 1, actor: agent });
    expect(result.ok === false && result.error.code).toBe("approval_requires_human");
  });

  it("refuses to approve an unknown or already approved version", async () => {
    const { deps } = setup();
    const unknown = await approveSpec(deps, { projectId, version: 4, actor: human });
    expect(unknown.ok === false && unknown.error.code).toBe("spec_not_found");
    await updateSpec(deps, { projectId, content: content(), actor: agent });
    await approveSpec(deps, { projectId, version: 1, actor: human });
    const again = await approveSpec(deps, { projectId, version: 1, actor: human });
    expect(again.ok === false && again.error.code).toBe("spec_locked");
  });

  it("archives version N when version N+1 is approved", async () => {
    const { deps, specs } = setup();
    await updateSpec(deps, { projectId, content: content(), actor: agent });
    await approveSpec(deps, { projectId, version: 1, actor: human });
    const revision = await openRevision(deps, { projectId, actor: human });
    expect(revision.ok && revision.value).toMatchObject({ version: 2, status: "draft" });
    await updateSpec(deps, { projectId, content: content({ title: "Todo v3" }), actor: agent });
    const result = await approveSpec(deps, { projectId, version: 3, actor: human });
    expect(result.ok).toBe(true);
    expect(specs.all.map((s) => [s.version, s.status])).toEqual([
      [1, "archived"],
      [2, "draft"],
      [3, "approved"],
    ]);
  });
});

describe("openRevision", () => {
  it("requires an approved latest version and a human", async () => {
    const { deps } = setup();
    const none = await openRevision(deps, { projectId, actor: human });
    expect(none.ok === false && none.error.code).toBe("spec_not_approved");
    const byAgent = await openRevision(deps, { projectId, actor: agent });
    expect(byAgent.ok === false && byAgent.error.code).toBe("approval_requires_human");
  });
});
