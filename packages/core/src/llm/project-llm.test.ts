import { describe, expect, it } from "vitest";
import { providerError } from "../domain/provider-error";
import { SecretValue } from "../domain/secret-value";
import type { LLMModel, LLMProviderName } from "../ports/llm-provider";
import { FakeEventLog } from "../testing/fake-event-log";
import { FakeLLMProvider, type FakeLLMResponse } from "../testing/fake-llm-provider";
import { FakeSecretStore } from "../testing/fake-secret-store";
import {
  type LLMProviderFactory,
  type ProjectLLMContext,
  projectGenerateText,
  projectStreamText,
} from "./project-llm";

const API_KEY = "sk-ant-api03-super-secret-key-ABCD";
const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

const models: Record<string, LLMModel> = {
  "claude-opus-5-5": {
    provider: "anthropic",
    modelId: "claude-opus-5-5",
    capabilities: { toolCalls: true, structuredOutput: true },
  },
  "deepseek-reasoner": {
    provider: "deepseek",
    modelId: "deepseek-reasoner",
    capabilities: { toolCalls: false, structuredOutput: false },
  },
};

function setup(responses: FakeLLMResponse[] = []) {
  const secrets = new FakeSecretStore();
  const events = new FakeEventLog();
  const keysSeen: string[] = [];
  const factory: LLMProviderFactory = {
    describe: (_provider: LLMProviderName, modelId: string) => models[modelId] ?? null,
    create: (model, apiKey) => {
      keysSeen.push(apiKey.reveal());
      return new FakeLLMProvider(responses, model);
    },
  };
  let clock = 1_000;
  const deps = { factory, secrets, events, now: () => (clock += 250) };
  return { deps, secrets, events, keysSeen };
}

async function context(
  secrets: FakeSecretStore,
  overrides: Partial<ProjectLLMContext> = {},
): Promise<ProjectLLMContext> {
  const ref = await secrets.put({ name: "project:p:anthropic", value: new SecretValue(API_KEY) });
  return {
    projectId: PROJECT_ID,
    status: "active",
    llmProvider: "anthropic",
    llmModel: "claude-opus-5-5",
    llmSecretRef: ref.ok ? ref.value : null,
    policy: { monthlyBudgetUsd: 20 },
    consumedMicroUsd: 0,
    actor: { actorType: "human", actorId: "user-1" },
    ...overrides,
  };
}

const chat = { purpose: "spec.chat", requiresTools: true };
const request = { messages: [{ role: "user" as const, content: "Idée confidentielle" }] };
const usage = { inputTokens: 1000, outputTokens: 500, costMicroUsd: 14_000 };

describe("projectGenerateText", () => {
  it("calls the model with the project key and logs llm.call without the prompt", async () => {
    const { deps, secrets, events, keysSeen } = setup([{ kind: "text", text: "Réponse", usage }]);
    const result = await projectGenerateText(deps, await context(secrets), chat, request);

    expect(result).toMatchObject({ ok: true, value: { text: "Réponse", usage } });
    expect(keysSeen).toEqual([API_KEY]);
    const logged = await events.list({ projectId: PROJECT_ID });
    expect(logged.ok && logged.value.map((event) => [event.type, event.payload])).toEqual([
      [
        "llm.call",
        {
          provider: "anthropic",
          model: "claude-opus-5-5",
          purpose: "spec.chat",
          inputTokens: 1000,
          outputTokens: 500,
          costMicroUsd: 14_000,
          durationMs: 250,
        },
      ],
    ]);
    const serialized = JSON.stringify(logged.ok ? logged.value : [], (_k, v) =>
      typeof v === "bigint" ? v.toString() : v,
    );
    expect(serialized).not.toContain(API_KEY);
    expect(serialized).not.toContain("Idée confidentielle");
  });

  it("refuses a model without tool calls for a task that needs them", async () => {
    const { deps, secrets, keysSeen } = setup();
    const ctx = await context(secrets, { llmProvider: "deepseek", llmModel: "deepseek-reasoner" });
    const result = await projectGenerateText(deps, ctx, chat, request);
    expect(result).toMatchObject({ ok: false, error: { code: "model_lacks_tools" } });
    expect(keysSeen).toEqual([]);
  });

  it("allows that model for a task without tools", async () => {
    const { deps, secrets } = setup([{ kind: "text", text: "ok", usage }]);
    const ctx = await context(secrets, { llmProvider: "deepseek", llmModel: "deepseek-reasoner" });
    const result = await projectGenerateText(
      deps,
      ctx,
      { purpose: "summary", requiresTools: false },
      request,
    );
    expect(result.ok).toBe(true);
  });

  it("returns missing_llm_key without a connection, or when the secret is gone", async () => {
    const { deps, secrets } = setup();
    const noConnection = await projectGenerateText(
      deps,
      await context(secrets, { llmSecretRef: null }),
      chat,
      request,
    );
    expect(noConnection).toMatchObject({
      ok: false,
      error: { code: "missing_llm_key", message: "aucune clé anthropic pour ce projet" },
    });

    const ctx = await context(secrets);
    if (ctx.llmSecretRef) await secrets.delete(ctx.llmSecretRef);
    const deleted = await projectGenerateText(deps, ctx, chat, request);
    expect(deleted).toMatchObject({ ok: false, error: { code: "missing_llm_key" } });
  });

  it("returns invalid_llm_key and logs connection.invalid on a 401", async () => {
    const { deps, secrets, events } = setup([
      { kind: "error", error: providerError("unauthorized", "invalid x-api-key") },
    ]);
    const result = await projectGenerateText(deps, await context(secrets), chat, request);
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_llm_key" } });
    const logged = await events.list({ projectId: PROJECT_ID });
    expect(logged.ok && logged.value.map((event) => event.type)).toEqual(["connection.invalid"]);
  });

  it("does not fall back to another provider on other failures", async () => {
    const { deps, secrets } = setup([
      { kind: "error", error: providerError("rate_limited", "slow down", 30) },
    ]);
    const result = await projectGenerateText(deps, await context(secrets), chat, request);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "llm_failed", providerCode: "rate_limited" },
    });
  });

  it("refuses when the project is paused, the model unknown or the budget spent", async () => {
    const { deps, secrets } = setup();
    const cases: [Partial<ProjectLLMContext>, string][] = [
      [{ status: "paused" }, "project_paused"],
      [{ llmModel: "gpt-unknown" }, "unknown_model"],
      [{ consumedMicroUsd: 20_000_000 }, "budget_exceeded"],
    ];
    for (const [overrides, code] of cases) {
      const result = await projectGenerateText(
        deps,
        await context(secrets, overrides),
        chat,
        request,
      );
      expect(result).toMatchObject({ ok: false, error: { code } });
    }
  });
});

describe("projectStreamText", () => {
  it("refuses when the adapter cannot stream", async () => {
    const { deps, secrets } = setup();
    const result = await projectStreamText(deps, await context(secrets), chat, request);
    expect(result).toMatchObject({ ok: false, error: { code: "llm_failed" } });
  });

  it("logs llm.call once the stream ends", async () => {
    const { deps, secrets, events } = setup();
    const streaming: LLMProviderFactory = {
      describe: deps.factory.describe,
      create: (model) => {
        const provider = new FakeLLMProvider([], model);
        return Object.assign(provider, {
          streamText: () => ({
            ok: true as const,
            value: {
              textStream: (async function* () {
                yield "Bon";
                yield "jour";
              })(),
              result: Promise.resolve({
                ok: true as const,
                value: { text: "Bonjour", toolCalls: [], usage },
              }),
            },
          }),
        });
      },
    };
    const result = await projectStreamText(
      { ...deps, factory: streaming },
      await context(secrets),
      chat,
      request,
    );
    if (!result.ok) throw new Error("stream refused");
    let text = "";
    for await (const chunk of result.value.textStream) text += chunk;
    expect(text).toBe("Bonjour");
    await result.value.result;
    const logged = await events.list({ projectId: PROJECT_ID });
    expect(logged.ok && logged.value.map((event) => event.type)).toEqual(["llm.call"]);
  });
});
