import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../src/client";
import { listConnections } from "../src/connections";
import { createConnection, createVaultSql, deleteConnection } from "../src/system/index";
import { connect, testDatabaseUrl } from "./database";

const sql = connect();
const db = createDatabase(testDatabaseUrl());
afterAll(async () => {
  await sql.end();
  await db.$client.end();
});

const SECRET = "sk-ant-test-0123456789-WXYZ";

async function seedProject(name: string): Promise<{ userId: string; projectId: string }> {
  const userId = randomUUID();
  const projectId = randomUUID();
  await sql`insert into auth.users (id, email) values (${userId}, ${`${name}@example.com`})`;
  await sql`insert into public.projects (id, owner_id, name) values (${projectId}, ${userId}, ${name})`;
  return { userId, projectId };
}

async function vaultRowCount(id: string): Promise<number> {
  const [row] = await sql<{ count: number }[]>`
    select count(*)::int as count from vault.secrets where id = ${id}
  `;
  return row?.count ?? 0;
}

let owner: { userId: string; projectId: string };
let stranger: { userId: string; projectId: string };

beforeAll(async () => {
  owner = await seedProject("vault-owner");
  stranger = await seedProject("vault-stranger");
});

describe("vault privileges", () => {
  const functions = [
    "private.vault_create_secret(text, text, text)",
    "private.vault_read_secret(uuid)",
    "private.vault_delete_secret(uuid)",
    "private.create_connection(uuid, uuid, public.connection_provider, text, text)",
    "private.delete_connection(uuid, uuid)",
  ];

  it.each(functions)("lets only service_role execute %s", async (fn) => {
    const [row] = await sql<{ anon: boolean; authenticated: boolean; service: boolean }[]>`
      select has_function_privilege('anon', ${fn}, 'execute') as anon,
             has_function_privilege('authenticated', ${fn}, 'execute') as authenticated,
             has_function_privilege('service_role', ${fn}, 'execute') as service
    `;
    expect(row).toEqual({ anon: false, authenticated: false, service: true });
  });

  it("refuses vault.secrets and the private functions to authenticated users", async () => {
    for (const statement of [
      "select * from vault.secrets",
      "select * from vault.decrypted_secrets",
      `select private.vault_read_secret('${randomUUID()}')`,
    ]) {
      await expect(
        sql.begin(async (tx) => {
          await tx.unsafe("set local role authenticated");
          await tx.unsafe(statement);
        }),
      ).rejects.toMatchObject({ code: "42501" });
    }
  });
});

describe("secret store SQL", () => {
  const vault = createVaultSql(db);

  it("writes, reads and deletes a secret", async () => {
    const id = await vault.createSecret({
      name: `test:${randomUUID()}`,
      secret: SECRET,
      description: "",
    });
    expect(await vault.readSecret(id)).toBe(SECRET);
    expect(await vault.deleteSecret(id)).toBe(true);
    expect(await vault.readSecret(id)).toBeNull();
    expect(await vault.deleteSecret(id)).toBe(false);
  });
});

describe("connections", () => {
  it("stores only a reference and the last four characters", async () => {
    const created = await createConnection(db, {
      ...owner,
      provider: "anthropic",
      label: "Clé perso",
      secret: SECRET,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const [row] = await sql`
      select * from public.connections where id = ${created.value.connectionId}
    `;
    expect(JSON.stringify(row)).not.toContain(SECRET);
    expect(row?.secret_hint).toBe("WXYZ");
    expect(await vaultRowCount(String(row?.vault_secret_id))).toBe(1);

    const [event] = await sql`
      select type, payload, actor_type, actor_id from public.events
      where project_id = ${owner.projectId} and type = 'connection.added'
    `;
    expect(event).toEqual({
      type: "connection.added",
      payload: { provider: "anthropic", label: "Clé perso" },
      actor_type: "human",
      actor_id: owner.userId,
    });

    const listed = await listConnections(db, owner.userId, owner.projectId);
    expect(listed).toMatchObject([
      { provider: "anthropic", label: "Clé perso", secretHint: "WXYZ" },
    ]);
    expect(JSON.stringify(listed)).not.toContain(SECRET);
    expect(await listConnections(db, stranger.userId, owner.projectId)).toEqual([]);
  });

  it("refuses a second connection for the same provider", async () => {
    const result = await createConnection(db, {
      ...owner,
      provider: "anthropic",
      label: null,
      secret: `${SECRET}-2`,
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "conflict", message: "une connexion existe déjà pour ce fournisseur" },
    });
  });

  it("refuses to create a connection in another user's project", async () => {
    const result = await createConnection(db, {
      userId: stranger.userId,
      projectId: owner.projectId,
      provider: "github",
      label: null,
      secret: SECRET,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("never echoes the secret in an error", async () => {
    const result = await createConnection(db, {
      ...owner,
      provider: "openai",
      label: null,
      secret: "short",
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    expect(JSON.stringify(result)).not.toContain("short");
  });

  it("deletes the secret with the connection, and logs the removal", async () => {
    const created = await createConnection(db, {
      ...owner,
      provider: "vercel",
      label: null,
      secret: SECRET,
    });
    if (!created.ok) throw new Error("setup failed");
    const [row] = await sql<{ vault_secret_id: string }[]>`
      select vault_secret_id from public.connections where id = ${created.value.connectionId}
    `;
    const secretId = String(row?.vault_secret_id);

    const refused = await deleteConnection(db, {
      userId: stranger.userId,
      connectionId: created.value.connectionId,
    });
    expect(refused).toEqual({ ok: true, value: { deleted: false } });
    expect(await vaultRowCount(secretId)).toBe(1);

    const deleted = await deleteConnection(db, {
      userId: owner.userId,
      connectionId: created.value.connectionId,
    });
    expect(deleted).toEqual({ ok: true, value: { deleted: true } });
    expect(await vaultRowCount(secretId)).toBe(0);

    const events = await sql`
      select payload from public.events where project_id = ${owner.projectId} and type = 'connection.removed'
    `;
    expect(events.map((event) => event.payload)).toEqual([{ provider: "vercel" }]);
  });
});
