import { describe, expect, it } from "vitest";
import { FakeLockProvider } from "./fake-lock-provider.js";
import { FakeRateLimiter } from "./fake-rate-limiter.js";
import { FakeScheduler } from "./fake-scheduler.js";

describe("FakeLockProvider", () => {
  it("expires locks and only releases with the right token", async () => {
    let now = 0;
    const locks = new FakeLockProvider(() => new Date(now));
    const lock = await locks.acquire("k", 10);
    if (!lock.ok || !lock.value) throw new Error("not acquired");
    expect(await locks.acquire("k", 10)).toEqual({ ok: true, value: null });
    expect(await locks.release({ key: "k", token: "other" })).toEqual({ ok: true, value: false });
    now = 11_000;
    const again = await locks.acquire("k", 10);
    expect(again.ok && again.value).not.toBeNull();
    expect(await locks.release(lock.value)).toEqual({ ok: true, value: false });
  });
});

describe("FakeRateLimiter", () => {
  it("allows up to the limit within a window, then resets", async () => {
    let now = 0;
    const limiter = new FakeRateLimiter(() => new Date(now));
    const decisions = [];
    for (let i = 0; i < 3; i += 1) decisions.push(await limiter.consume("u", 2, 60));
    expect(decisions.map((d) => d.ok && d.value.allowed)).toEqual([true, true, false]);
    now = 60_000;
    const reset = await limiter.consume("u", 2, 60);
    expect(reset.ok && reset.value).toMatchObject({ allowed: true, remaining: 1 });
  });
});

describe("FakeScheduler", () => {
  it("records requests and deduplicates by id", async () => {
    const scheduler = new FakeScheduler();
    const first = await scheduler.schedule({
      path: "/api/qstash/x",
      body: {},
      deduplicationId: "d",
    });
    const second = await scheduler.schedule({
      path: "/api/qstash/x",
      body: {},
      deduplicationId: "d",
    });
    expect(first).toEqual(second);
    expect(scheduler.scheduled).toHaveLength(1);
    const invalid = await scheduler.schedule({ path: "https://evil.example", body: {} });
    expect(invalid.ok === false && invalid.error.code).toBe("invalid_request");
  });
});
