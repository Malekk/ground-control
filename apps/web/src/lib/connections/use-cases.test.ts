import { describe, expect, it } from "vitest";
import { createFakeConnectionGateway } from "./fake-connection-gateway";
import { addConnection, type Logger, listProjectConnections, removeConnection } from "./use-cases";

const OWNER = "11111111-1111-4111-8111-111111111111";
const STRANGER = "22222222-2222-4222-8222-222222222222";
const PROJECT = "33333333-3333-4333-8333-333333333333";
const SECRET = "sk-ant-api03-very-secret-value-WXYZ";

function capturingLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  const write = (message: string, context?: Record<string, string>) =>
    lines.push(JSON.stringify({ message, context }));
  return { lines, info: write, warn: write };
}

function setup() {
  const fake = createFakeConnectionGateway({ [PROJECT]: OWNER });
  const logger = capturingLogger();
  return { ...fake, logger, deps: { gateway: fake.gateway, logger } };
}

const form = (overrides: Record<string, unknown> = {}) => ({
  provider: "anthropic",
  label: "Clé perso",
  secret: SECRET,
  ...overrides,
});

describe("addConnection", () => {
  it("adds a connection and returns the list without the secret", async () => {
    const { deps } = setup();
    const result = await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });

    expect(result).toMatchObject({
      ok: true,
      value: [{ provider: "anthropic", label: "Clé perso", secretHint: "WXYZ" }],
    });
    expect(JSON.stringify(result)).not.toContain(SECRET);

    const listed = await listProjectConnections(deps.gateway, OWNER, PROJECT);
    expect(JSON.stringify(listed)).not.toContain(SECRET);
  });

  it("never writes the secret to the logs, on success or failure", async () => {
    const { deps, logger } = setup();
    await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    await addConnection(deps, { userId: STRANGER, projectId: PROJECT, form: form() });

    expect(logger.lines.length).toBeGreaterThan(0);
    expect(logger.lines.join("\n")).not.toContain(SECRET);
  });

  it.each([
    ["anthropic", "sk-wrong-prefix-0000000000000"],
    ["github", "not-a-github-token-000000000"],
    ["openai", "short"],
  ])("rejects a %s key with the wrong format, without echoing it", async (provider, secret) => {
    const { deps, connections } = setup();
    const result = await addConnection(deps, {
      userId: OWNER,
      projectId: PROJECT,
      form: form({ provider, secret }),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_secret_format" } });
    expect(JSON.stringify(result)).not.toContain(secret);
    expect(connections.size).toBe(0);
  });

  it("refuses a second key for the same provider", async () => {
    const { deps } = setup();
    await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    const again = await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    expect(again).toMatchObject({ ok: false, error: { code: "conflict" } });
  });

  it("refuses to add a connection to another user's project", async () => {
    const { deps } = setup();
    const result = await addConnection(deps, {
      userId: STRANGER,
      projectId: PROJECT,
      form: form(),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });
});

describe("removeConnection", () => {
  it("removes the connection", async () => {
    const { deps, connections } = setup();
    const added = await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    const id = added.ok ? added.value[0]?.id : undefined;
    if (!id) throw new Error("setup failed");

    const result = await removeConnection(deps, {
      userId: OWNER,
      projectId: PROJECT,
      connectionId: id,
    });
    expect(result).toEqual({ ok: true, value: [] });
    expect(connections.size).toBe(0);
  });

  it("returns not_found for another user's connection", async () => {
    const { deps, connections } = setup();
    const added = await addConnection(deps, { userId: OWNER, projectId: PROJECT, form: form() });
    const id = added.ok ? added.value[0]?.id : undefined;
    if (!id) throw new Error("setup failed");

    const result = await removeConnection(deps, {
      userId: STRANGER,
      projectId: PROJECT,
      connectionId: id,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(connections.size).toBe(1);
  });
});
