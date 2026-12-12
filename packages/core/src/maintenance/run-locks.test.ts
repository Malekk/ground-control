import { describe, expect, it } from "vitest";
import { lockKeys } from "../ports/lock-provider.js";
import { FakeLockProvider } from "../testing/fake-lock-provider.js";
import { acquireRunLocks, releaseRunLocks } from "./run-locks.js";

const target = { projectId: "p1", ticketId: "t1" };

describe("acquireRunLocks", () => {
  it("lets only one of two simultaneous triggers of the same ticket through", async () => {
    const locks = new FakeLockProvider();
    const [first, second] = await Promise.all([
      acquireRunLocks(locks, target),
      acquireRunLocks(locks, target),
    ]);
    expect([first.ok, second.ok].filter(Boolean)).toHaveLength(1);
    const refused = first.ok ? second : first;
    expect(refused.ok === false && refused.error.code).toBe("project_busy");
  });

  it("refuses a second ticket of the same project (one run per project)", async () => {
    const locks = new FakeLockProvider();
    await acquireRunLocks(locks, target);
    const other = await acquireRunLocks(locks, { projectId: "p1", ticketId: "t2" });
    expect(other.ok === false && other.error.code).toBe("project_busy");
  });

  it("releases the project lock when the ticket is already locked", async () => {
    const locks = new FakeLockProvider();
    await locks.acquire(lockKeys.ticket("t1"), 60);
    const result = await acquireRunLocks(locks, target);
    expect(result.ok === false && result.error.code).toBe("ticket_busy");
    expect(locks.isHeld(lockKeys.project("p1"))).toBe(false);
  });

  it("frees both locks at the end of the run", async () => {
    const locks = new FakeLockProvider();
    const held = await acquireRunLocks(locks, target);
    if (!held.ok) throw new Error("locks not acquired");
    await releaseRunLocks(locks, held.value);
    expect((await acquireRunLocks(locks, target)).ok).toBe(true);
  });
});
