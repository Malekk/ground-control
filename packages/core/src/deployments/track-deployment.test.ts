import { describe, expect, it } from "vitest";
import type { Deployment } from "../ports/deploy-provider.js";
import { FakeDeployProvider } from "../testing/fake-deploy-provider.js";
import { FakeEventLog } from "../testing/fake-event-log.js";
import { FakeScheduler } from "../testing/fake-scheduler.js";
import {
  DEPLOY_POLL_PATH,
  type DeployPollMessage,
  pollDeployment,
  startDeployTracking,
} from "./track-deployment.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const mergedAt = new Date("2026-12-12T10:00:00Z");
const minutesLater = (minutes: number) => new Date(mergedAt.getTime() + minutes * 60_000);

const deployment = (status: Deployment["status"]): Deployment => ({
  id: "dpl_1",
  commitSha: "abc123",
  environment: "production",
  status,
  url: "https://app.example.app",
  createdAt: mergedAt,
});

const setup = (deployments: Deployment[] = []) => {
  const deploy = new FakeDeployProvider(deployments);
  const scheduler = new FakeScheduler();
  const events = new FakeEventLog();
  return { deploy, scheduler, events, deps: { deploy, scheduler, events } };
};

const message = (overrides: Partial<DeployPollMessage> = {}): DeployPollMessage => ({
  projectId,
  commitSha: "abc123",
  startedAt: mergedAt.toISOString(),
  lastStatus: null,
  attempt: 1,
  ...overrides,
});

describe("deployment tracking", () => {
  it("reschedules every 60 s while the deployment is not found yet", async () => {
    const { deps, scheduler, events } = setup();
    const result = await startDeployTracking(deps, { projectId, commitSha: "abc123" }, mergedAt);
    expect(result).toEqual({ ok: true, value: { kind: "rescheduled", status: null } });
    expect(scheduler.scheduled[0]).toMatchObject({
      path: DEPLOY_POLL_PATH,
      delaySeconds: 60,
      body: { commitSha: "abc123", attempt: 2, lastStatus: null },
    });
    expect(events.all).toHaveLength(0);
  });

  it("logs a status change once and keeps polling while building", async () => {
    const { deps, events, scheduler } = setup([deployment("pending")]);
    await pollDeployment(deps, message(), minutesLater(1));
    await pollDeployment(deps, message({ lastStatus: "pending", attempt: 2 }), minutesLater(2));
    expect(events.all.map((e) => e.type)).toEqual(["deploy.status_changed"]);
    expect(scheduler.scheduled).toHaveLength(2);
  });

  it("stops on success", async () => {
    const { deps, scheduler } = setup([deployment("succeeded")]);
    const result = await pollDeployment(deps, message({ lastStatus: "pending" }), minutesLater(3));
    expect(result).toEqual({
      ok: true,
      value: { kind: "finished", status: "succeeded", deploymentId: "dpl_1", alert: false },
    });
    expect(scheduler.scheduled).toHaveLength(0);
  });

  it("raises an alert and logs deploy.status_changed on error", async () => {
    const { deps, events, scheduler } = setup([deployment("failed")]);
    const result = await pollDeployment(deps, message({ lastStatus: "pending" }), minutesLater(4));
    expect(result.ok && result.value).toMatchObject({
      kind: "finished",
      status: "failed",
      alert: true,
    });
    expect(events.all[0]).toMatchObject({
      type: "deploy.status_changed",
      actorType: "system",
      payload: { deploymentId: "dpl_1", status: "failed" },
    });
    expect(scheduler.scheduled).toHaveLength(0);
  });

  it("stops polling after 30 minutes", async () => {
    const { deps, scheduler } = setup([deployment("pending")]);
    const result = await pollDeployment(deps, message({ lastStatus: "pending" }), minutesLater(30));
    expect(result).toEqual({ ok: true, value: { kind: "timed_out", status: "pending" } });
    expect(scheduler.scheduled).toHaveLength(0);
  });
});
