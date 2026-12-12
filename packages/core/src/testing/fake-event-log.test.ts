import { describe, expect, it } from "vitest";
import type { NewEvent } from "../domain/event.js";
import { FakeEventLog } from "./fake-event-log.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const otherProjectId = "8f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";

const tick = (overrides: Partial<NewEvent> = {}): NewEvent =>
  ({
    projectId,
    runId: null,
    actorType: "system",
    actorId: null,
    type: "system.daily_tick",
    payload: {},
    ...overrides,
  }) as NewEvent;

describe("FakeEventLog", () => {
  it("appends events with a sequential id and a timestamp", async () => {
    const now = new Date("2026-12-12T06:00:00Z");
    const log = new FakeEventLog(() => now);
    const first = await log.append(tick());
    const second = await log.append(tick());
    expect(first.ok && first.value).toMatchObject({ id: 1n, createdAt: now });
    expect(second.ok && second.value.id).toBe(2n);
  });

  it("rejects an event whose payload does not match its type", async () => {
    const log = new FakeEventLog();
    const result = await log.append(
      tick({ type: "ticket.ready", payload: {} } as Partial<NewEvent>),
    );
    expect(result.ok === false && result.error.code).toBe("invalid_request");
    expect(log.all).toHaveLength(0);
  });

  it("lists events of a project, newest first, with filters", async () => {
    let clock = 0;
    const log = new FakeEventLog(() => new Date(Date.UTC(2026, 0, 1) + clock++ * 1000));
    await log.append(tick());
    await log.append(
      tick({
        type: "project.paused",
        payload: { reason: "arrêt" },
        actorType: "human",
        actorId: "u1",
      } as Partial<NewEvent>),
    );
    await log.append(tick({ projectId: otherProjectId }));
    await log.append(tick());

    const all = await log.list({ projectId });
    expect(all.ok && all.value.map((e) => e.id)).toEqual([4n, 2n, 1n]);

    const human = await log.list({ projectId, actorType: "human" });
    expect(human.ok && human.value.map((e) => e.type)).toEqual(["project.paused"]);

    const ticks = await log.list({ projectId, types: ["system.daily_tick"], limit: 1 });
    expect(ticks.ok && ticks.value.map((e) => e.id)).toEqual([4n]);

    const recent = await log.list({ projectId, since: new Date(Date.UTC(2026, 0, 1) + 1000) });
    expect(recent.ok && recent.value.map((e) => e.id)).toEqual([4n, 2n]);
  });

  it("rejects an invalid query", async () => {
    const result = await new FakeEventLog().list({ projectId, limit: 10_000 });
    expect(result.ok === false && result.error.code).toBe("invalid_request");
  });
});
