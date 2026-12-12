import { describe, expect, it } from "vitest";
import { z } from "zod";
import { providerError } from "../domain/provider-error.js";
import { FakeLLMProvider } from "./fake-llm-provider.js";

const messages = [{ role: "user" as const, content: "Bonjour" }];
const schema = z.object({ answer: z.string() });

describe("FakeLLMProvider", () => {
  it("returns scripted responses in order and records calls", async () => {
    const llm = new FakeLLMProvider([
      { kind: "text", text: "Salut" },
      { kind: "object", object: { answer: "42" } },
    ]);
    const text = await llm.generateText({ system: "sys", messages });
    expect(text.ok && text.value.text).toBe("Salut");
    const object = await llm.generateObject({ schema, messages });
    expect(object.ok && object.value.object).toEqual({ answer: "42" });
    expect(llm.calls.map((call) => call.method)).toEqual(["generateText", "generateObject"]);
    expect(llm.calls[0]?.request.system).toBe("sys");
    expect(llm.remainingResponses).toBe(0);
  });

  it("rejects an object that does not match the schema", async () => {
    const llm = new FakeLLMProvider([{ kind: "object", object: { answer: 42 } }]);
    const result = await llm.generateObject({ schema, messages });
    expect(result.ok === false && result.error.code).toBe("invalid_response");
  });

  it("returns scripted errors and fails when the queue is empty", async () => {
    const llm = new FakeLLMProvider([
      { kind: "error", error: providerError("rate_limited", "trop d'appels", 30) },
    ]);
    const limited = await llm.generateText({ messages });
    expect(limited.ok === false && limited.error).toEqual({
      code: "rate_limited",
      message: "trop d'appels",
      retryAfterSeconds: 30,
    });
    const empty = await llm.generateText({ messages });
    expect(empty.ok === false && empty.error.code).toBe("unavailable");
  });

  it("refuses tools when the model cannot call tools", async () => {
    const llm = new FakeLLMProvider([{ kind: "text", text: "x" }], {
      provider: "deepseek",
      modelId: "deepseek-reasoner",
      capabilities: { toolCalls: false, structuredOutput: true },
    });
    const result = await llm.generateText({
      messages,
      tools: [{ name: "search", description: "Recherche", inputSchema: z.object({}) }],
    });
    expect(result.ok === false && result.error.code).toBe("unsupported");
    expect(llm.remainingResponses).toBe(1);
  });

  it("returns tool calls with usage", async () => {
    const usage = { inputTokens: 10, outputTokens: 5, costMicroUsd: 1000 };
    const llm = new FakeLLMProvider([
      { kind: "text", text: "", toolCalls: [{ toolName: "search", input: { q: "x" } }], usage },
    ]);
    const result = await llm.generateText({ messages });
    expect(result.ok && result.value).toEqual({
      text: "",
      toolCalls: [{ toolName: "search", input: { q: "x" } }],
      usage,
    });
  });

  it("reports a mismatch between the scripted kind and the method", async () => {
    const llm = new FakeLLMProvider([{ kind: "text", text: "x" }]);
    const result = await llm.generateObject({ schema, messages });
    expect(result.ok === false && result.error.code).toBe("invalid_response");
  });
});
