import { describe, expect, it } from "vitest";
import type { Deployment } from "../ports/deploy-provider.js";
import { FakeDeployProvider } from "./fake-deploy-provider.js";

const deployment = (overrides: Partial<Deployment> = {}): Deployment => ({
  id: "dpl_1",
  commitSha: "abc123",
  environment: "production",
  status: "pending",
  url: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});

describe("FakeDeployProvider", () => {
  it("returns the latest deployment of a commit for an environment", async () => {
    const provider = new FakeDeployProvider([
      deployment(),
      deployment({ id: "dpl_2", createdAt: new Date("2026-01-02T00:00:00Z") }),
      deployment({ id: "dpl_3", environment: "preview", createdAt: new Date("2026-01-03") }),
    ]);
    const result = await provider.getDeploymentForCommit("abc123", "production");
    expect(result.ok && result.value.id).toBe("dpl_2");
  });

  it("updates a deployment status", async () => {
    const provider = new FakeDeployProvider([deployment()]);
    provider.setDeployment(deployment({ status: "failed" }));
    const result = await provider.getDeployment("dpl_1");
    expect(result.ok && result.value.status).toBe("failed");
  });

  it("returns not_found when nothing matches", async () => {
    const provider = new FakeDeployProvider();
    const byId = await provider.getDeployment("nope");
    const byCommit = await provider.getDeploymentForCommit("nope", "production");
    expect(byId.ok === false && byId.error.code).toBe("not_found");
    expect(byCommit.ok === false && byCommit.error.code).toBe("not_found");
  });
});
