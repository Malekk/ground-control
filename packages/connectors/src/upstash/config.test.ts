import { describe, expect, it } from "vitest";
import { createUpstashAdapters, upstashEnvSchema } from "./config.js";

describe("createUpstashAdapters", () => {
  it("validates the environment and builds adapters without any network call", () => {
    const env = upstashEnvSchema.parse({
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "token",
      QSTASH_TOKEN: "qstash",
      QSTASH_CURRENT_SIGNING_KEY: "current",
      QSTASH_NEXT_SIGNING_KEY: "next",
      NEXT_PUBLIC_APP_URL: "https://gc.example.app",
    });
    const adapters = createUpstashAdapters(env);
    expect(Object.keys(adapters).sort()).toEqual([
      "appUrl",
      "locks",
      "rateLimiter",
      "scheduler",
      "verifier",
    ]);
  });

  it("refuses an incomplete environment", () => {
    expect(upstashEnvSchema.safeParse({ QSTASH_TOKEN: "x" }).success).toBe(false);
  });
});
