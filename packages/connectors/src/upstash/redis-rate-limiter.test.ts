import { describe, expect, it } from "vitest";
import { FIXED_WINDOW_SCRIPT, RedisRateLimiter } from "./redis-rate-limiter.js";

const now = new Date("2026-12-12T10:00:00Z");

/** Émule le script de fenêtre fixe : compteur et TTL par clé. */
const fakeRedis = () => {
  const counts = new Map<string, number>();
  const calls: { keys: string[]; args: string[] }[] = [];
  return {
    calls,
    eval: async (script: string, keys: string[], args: string[]) => {
      if (script !== FIXED_WINDOW_SCRIPT) throw new Error("unexpected script");
      calls.push({ keys, args });
      const key = keys[0] ?? "";
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return [count, 42];
    },
  };
};

describe("RedisRateLimiter", () => {
  it("allows 30 LLM calls per minute, then refuses (D-025)", async () => {
    const redis = fakeRedis();
    const limiter = new RedisRateLimiter(redis, () => now);
    const decisions = [];
    for (let i = 0; i < 31; i += 1)
      decisions.push(await limiter.consume("ratelimit:llm:u1", 30, 60));
    expect(decisions.filter((d) => d.ok && d.value.allowed)).toHaveLength(30);
    expect(decisions.at(-1)).toEqual({
      ok: true,
      value: { allowed: false, remaining: 0, resetAt: new Date(now.getTime() + 42_000) },
    });
    expect(redis.calls[0]).toEqual({ keys: ["ratelimit:llm:u1"], args: ["60"] });
  });

  it("reports an unexpected reply and a failing client", async () => {
    const odd = new RedisRateLimiter({ eval: async () => "nope" });
    expect((await odd.consume("k", 1, 60)).ok).toBe(false);
    const down = new RedisRateLimiter({ eval: () => Promise.reject(new Error("down")) });
    const result = await down.consume("k", 1, 60);
    expect(result.ok === false && result.error.code).toBe("unavailable");
  });
});
