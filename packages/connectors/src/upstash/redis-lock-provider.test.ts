import { describe, expect, it } from "vitest";
import {
  RELEASE_LOCK_SCRIPT,
  type RedisCommands,
  RedisLockProvider,
} from "./redis-lock-provider.js";

/** Redis en mémoire qui émule SET NX EX et le script de libération. */
class InMemoryRedis implements RedisCommands {
  readonly store = new Map<string, string>();
  readonly setCalls: { key: string; options: { nx: true; ex: number } }[] = [];

  async set(key: string, value: string, options: { nx: true; ex: number }): Promise<unknown> {
    this.setCalls.push({ key, options });
    await Promise.resolve();
    if (this.store.has(key)) return null;
    this.store.set(key, value);
    return "OK";
  }

  async eval(script: string, keys: string[], args: string[]): Promise<unknown> {
    if (script !== RELEASE_LOCK_SCRIPT) throw new Error("unexpected script");
    const [key] = keys;
    if (key !== undefined && this.store.get(key) === args[0]) {
      this.store.delete(key);
      return 1;
    }
    return 0;
  }
}

const failing: RedisCommands = {
  set: () => Promise.reject(new Error("https://secret-db.upstash.io refused")),
  eval: () => Promise.reject(new Error("down")),
};

describe("RedisLockProvider", () => {
  it("uses SET NX EX and lets only one of two simultaneous acquisitions win", async () => {
    const redis = new InMemoryRedis();
    let n = 0;
    const locks = new RedisLockProvider(redis, () => `token-${++n}`);
    const [a, b] = await Promise.all([
      locks.acquire("lock:ticket:1", 21_600),
      locks.acquire("lock:ticket:1", 21_600),
    ]);
    const won = [a, b].filter((r) => r.ok && r.value !== null);
    expect(won).toHaveLength(1);
    expect(redis.setCalls[0]).toEqual({ key: "lock:ticket:1", options: { nx: true, ex: 21_600 } });
  });

  it("releases only with the owner token", async () => {
    const redis = new InMemoryRedis();
    const locks = new RedisLockProvider(redis, () => "mine");
    const lock = await locks.acquire("k", 60);
    if (!lock.ok || !lock.value) throw new Error("not acquired");
    expect(await locks.release({ key: "k", token: "theirs" })).toEqual({ ok: true, value: false });
    expect(await locks.release(lock.value)).toEqual({ ok: true, value: true });
    expect(redis.store.has("k")).toBe(false);
  });

  it("turns client failures into unavailable errors without leaking details", async () => {
    const locks = new RedisLockProvider(failing);
    const acquired = await locks.acquire("k", 60);
    expect(acquired).toEqual({
      ok: false,
      error: { code: "unavailable", message: "Upstash Redis ne répond pas" },
    });
    expect((await locks.release({ key: "k", token: "t" })).ok).toBe(false);
  });
});
