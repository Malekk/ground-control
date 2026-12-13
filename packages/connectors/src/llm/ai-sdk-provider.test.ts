import { projectGenerateObject, SecretValue } from "@ground-control/core";
import { FakeEventLog, FakeSecretStore } from "@ground-control/core/testing";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { costMicroUsd, findCatalogEntry, MODEL_CATALOG } from "./catalog";
import { createLLMProviderFactory, type LanguageModelBuilder } from "./factory";

const usage = (input: number, output: number) => ({
  inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: output, text: output, reasoning: undefined },
});

function textModel(text: string, input = 1000, output = 500) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: usage(input, output),
      warnings: [],
    }),
  });
}

/** Constructeur de modèles qui enregistre le fournisseur choisi, sans aucun appel réseau. */
function recordingBuilder(make: () => MockLanguageModelV4) {
  const built: { provider: string; modelId: string; key: string }[] = [];
  const build: LanguageModelBuilder = (provider, modelId, apiKey) => {
    built.push({ provider, modelId, key: apiKey.reveal() });
    return make();
  };
  return { build, built };
}

const specSchema = z.object({ title: z.string(), goals: z.array(z.string()).min(1) });
const prompt = { messages: [{ role: "user" as const, content: "Une appli de covoiturage" }] };

describe("model catalog", () => {
  it("has the default model and integer prices only", () => {
    expect(findCatalogEntry("anthropic", "claude-opus-5-5")).not.toBeNull();
    for (const entry of MODEL_CATALOG) {
      expect(Number.isInteger(entry.inputMicroUsdPerMillion)).toBe(true);
      expect(Number.isInteger(entry.outputMicroUsdPerMillion)).toBe(true);
    }
  });

  it("marks DeepSeek R1 as unable to call tools", () => {
    expect(findCatalogEntry("deepseek", "deepseek-reasoner")?.supportsTools).toBe(false);
  });

  it("computes the cost in integer micro-dollars, rounded up", () => {
    const opus = findCatalogEntry("anthropic", "claude-opus-5-5");
    const haiku = findCatalogEntry("anthropic", "claude-haiku-5-5");
    if (!opus || !haiku) throw new Error("catalog");
    // 1000 × 4 $/M + 500 × 20 $/M = 0,004 + 0,010 = 0,014 $ = 14 000 µ$
    expect(costMicroUsd(opus, { inputTokens: 1000, outputTokens: 500 })).toBe(14_000);
    // 3 × 0,10 $/M = 0,3 µ$ → 1 µ$ (arrondi supérieur)
    expect(costMicroUsd(haiku, { inputTokens: 3, outputTokens: 0 })).toBe(1);
    expect(costMicroUsd(haiku, { inputTokens: 0, outputTokens: 0 })).toBe(0);
    // Grands volumes : pas d'erreur flottante.
    expect(costMicroUsd(opus, { inputTokens: 123_456_789, outputTokens: 98_765_432 })).toBe(
      123_456_789 * 4 + 98_765_432 * 20,
    );
  });
});

describe("AiSdkLLMProvider", () => {
  it.each([
    ["anthropic", "claude-opus-5-5"],
    ["openai", "gpt-5"],
    ["deepseek", "deepseek-chat"],
  ] as const)("runs the same structured prompt with %s", async (provider, modelId) => {
    const { build, built } = recordingBuilder(() =>
      textModel(JSON.stringify({ title: "Covoit", goals: ["Réduire les trajets à vide"] })),
    );
    const factory = createLLMProviderFactory(build);
    const model = factory.describe(provider, modelId);
    if (!model) throw new Error("catalog");
    const llm = factory.create(model, new SecretValue(`key-${provider}`));

    const result = await llm.generateObject({ ...prompt, schema: specSchema, schemaName: "spec" });

    expect(built).toEqual([{ provider, modelId, key: `key-${provider}` }]);
    expect(result).toMatchObject({
      ok: true,
      value: { object: { title: "Covoit", goals: ["Réduire les trajets à vide"] } },
    });
    const entry = findCatalogEntry(provider, modelId);
    if (!entry || !result.ok) throw new Error("unexpected");
    expect(result.value.usage).toEqual({
      inputTokens: 1000,
      outputTokens: 500,
      costMicroUsd: costMicroUsd(entry, { inputTokens: 1000, outputTokens: 500 }),
    });
  });

  it("rejects an output that does not match the schema", async () => {
    const factory = createLLMProviderFactory(() => textModel(JSON.stringify({ title: 42 })));
    const model = factory.describe("anthropic", "claude-opus-5-5");
    if (!model) throw new Error("catalog");
    const result = await factory
      .create(model, new SecretValue("k"))
      .generateObject({ ...prompt, schema: specSchema });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_response" } });
  });

  it("returns tool calls without executing them", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [
          {
            type: "tool-call",
            toolCallId: "call-1",
            toolName: "updateSpec",
            input: JSON.stringify({ title: "Covoit" }),
          },
        ],
        finishReason: { unified: "tool-calls", raw: undefined },
        usage: usage(10, 5),
        warnings: [],
      }),
    });
    const factory = createLLMProviderFactory(() => model);
    const described = factory.describe("anthropic", "claude-opus-5-5");
    if (!described) throw new Error("catalog");
    const result = await factory.create(described, new SecretValue("k")).generateText({
      ...prompt,
      tools: [
        {
          name: "updateSpec",
          description: "Met à jour la spec",
          inputSchema: z.object({ title: z.string() }),
        },
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      value: { toolCalls: [{ toolName: "updateSpec", input: { title: "Covoit" } }] },
    });
    // Jamais d'appel d'outil forcé (D-016) : le choix reste automatique.
    expect(model.doGenerateCalls[0]?.toolChoice).toEqual({ type: "auto" });
  });

  it("refuses tools on a model that cannot call them", async () => {
    const factory = createLLMProviderFactory(() => textModel("x"));
    const r1 = factory.describe("deepseek", "deepseek-reasoner");
    if (!r1) throw new Error("catalog");
    const result = await factory.create(r1, new SecretValue("k")).generateText({
      ...prompt,
      tools: [{ name: "t", description: "t", inputSchema: z.object({}) }],
    });
    expect(result).toMatchObject({ ok: false, error: { code: "unsupported" } });
  });

  it("maps a 401 to unauthorized with a fixed message", async () => {
    const failing = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new APICallError({
          message: "invalid x-api-key sk-ant-leaked",
          url: "https://api.example.test",
          requestBodyValues: {},
          statusCode: 401,
          isRetryable: false,
        });
      },
    });
    const factory = createLLMProviderFactory(() => failing);
    const model = factory.describe("anthropic", "claude-opus-5-5");
    if (!model) throw new Error("catalog");
    const result = await factory.create(model, new SecretValue("k")).generateText(prompt);
    expect(result).toEqual({
      ok: false,
      error: { code: "unauthorized", message: "clé refusée par le fournisseur" },
    });
  });

  it("streams text, then reports usage and cost", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "t" },
            { type: "text-delta", id: "t", delta: "Bon" },
            { type: "text-delta", id: "t", delta: "jour" },
            { type: "text-end", id: "t" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: undefined },
              usage: usage(3, 2),
            },
          ],
        }),
      }),
    });
    const factory = createLLMProviderFactory(() => model);
    const described = factory.describe("anthropic", "claude-opus-5-5");
    if (!described) throw new Error("catalog");
    const stream = factory.create(described, new SecretValue("k")).streamText(prompt);
    if (!stream.ok) throw new Error("refused");

    const chunks: string[] = [];
    for await (const chunk of stream.value.textStream) chunks.push(chunk);
    expect(chunks.join("")).toBe("Bonjour");
    expect(await stream.value.result).toMatchObject({
      ok: true,
      value: { text: "Bonjour", usage: { inputTokens: 3, outputTokens: 2, costMicroUsd: 52 } },
    });
  });
});

describe("project LLM call with the AI SDK adapter", () => {
  it("never writes the key to events or logs", async () => {
    const KEY = "sk-ant-api03-never-log-me-XYZW";
    const secrets = new FakeSecretStore();
    const events = new FakeEventLog();
    const ref = await secrets.put({ name: "project:p:anthropic", value: new SecretValue(KEY) });
    if (!ref.ok) throw new Error("setup");
    const logs: string[] = [];
    const capture = (...args: unknown[]) => logs.push(args.map(String).join(" "));
    const original = {
      log: console.log,
      warn: console.warn,
      error: console.error,
      info: console.info,
    };
    Object.assign(console, { log: capture, warn: capture, error: capture, info: capture });
    try {
      const factory = createLLMProviderFactory(() =>
        textModel(JSON.stringify({ title: "T", goals: ["G"] })),
      );
      const result = await projectGenerateObject(
        { factory, secrets, events },
        {
          projectId: "11111111-1111-4111-8111-111111111111",
          status: "active",
          llmProvider: "anthropic",
          llmModel: "claude-opus-5-5",
          llmSecretRef: ref.value,
          policy: { monthlyBudgetUsd: 20 },
          consumedMicroUsd: 0,
          actor: { actorType: "agent", actorId: "spec-agent" },
        },
        { purpose: "spec.chat", requiresTools: false },
        { ...prompt, schema: specSchema },
      );
      expect(result.ok).toBe(true);
    } finally {
      Object.assign(console, original);
    }
    const journal = JSON.stringify(events.all, (_k, v) => (typeof v === "bigint" ? String(v) : v));
    expect(journal).toContain("llm.call");
    expect(journal).not.toContain(KEY);
    expect(logs.join("\n")).not.toContain(KEY);
  });
});
