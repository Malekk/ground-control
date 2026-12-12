import { describe, expect, it } from "vitest";
import { FakeEventLog } from "../testing/fake-event-log.js";
import { FakeProjectRepository } from "../testing/fake-project-repository.js";
import { FakeRunRepository } from "../testing/fake-run-repository.js";
import { buildProject, buildRun, PROJECT_ID } from "./builders.test-helpers.js";
import { runDailyMaintenance } from "./daily-maintenance.js";

const now = new Date("2026-12-12T06:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

describe("runDailyMaintenance", () => {
  it("fails runs running for more than 6 hours and logs a daily tick per active project", async () => {
    const runs = new FakeRunRepository([
      buildRun({
        id: "11111111-1111-4111-8111-000000000001",
        startedAt: hoursAgo(7),
        costMicroUsd: 5,
      }),
      buildRun({ id: "11111111-1111-4111-8111-000000000002", startedAt: hoursAgo(5) }),
      buildRun({
        id: "11111111-1111-4111-8111-000000000003",
        startedAt: hoursAgo(9),
        status: "succeeded",
      }),
    ]);
    const otherProject = "8f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
    const projects = new FakeProjectRepository([
      buildProject(),
      buildProject({ id: otherProject, status: "paused" }),
    ]);
    const events = new FakeEventLog(() => now);

    const result = await runDailyMaintenance({ runs, projects, events }, now);

    expect(result.ok && result.value).toEqual({
      failedRunIds: ["11111111-1111-4111-8111-000000000001"],
      tickedProjectIds: [PROJECT_ID],
      failures: [],
    });
    expect(runs.all.map((run) => run.status)).toEqual(["failed", "running", "succeeded"]);
    expect(events.all.map((event) => [event.type, event.actorType])).toEqual([
      ["run.finished", "system"],
      ["system.daily_tick", "system"],
    ]);
    expect(events.all[0]?.payload).toMatchObject({ status: "failed", durationMs: 7 * 3_600_000 });
  });

  it("does nothing but tick when no run is stale", async () => {
    const events = new FakeEventLog();
    const result = await runDailyMaintenance(
      {
        runs: new FakeRunRepository(),
        projects: new FakeProjectRepository([buildProject()]),
        events,
      },
      now,
    );
    expect(result.ok && result.value.failedRunIds).toEqual([]);
    expect(events.all.map((event) => event.type)).toEqual(["system.daily_tick"]);
  });
});
