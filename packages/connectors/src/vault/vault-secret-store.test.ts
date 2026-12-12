import { SecretValue } from "@ground-control/core";
import type { VaultSql } from "@ground-control/db/system";
import { describe, expect, it, vi } from "vitest";
import { VaultSecretStore } from "./vault-secret-store";

const SECRET = "ghp_supersecretvalue1234";

/** Coffre SQL en mémoire ; `failWith` simule une erreur Postgres qui recopie la valeur. */
function fakeVaultSql(failWith?: string): VaultSql & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  const fail = () => {
    if (failWith) {
      throw Object.assign(new Error(`Failing row contains (${SECRET})`), {
        code: failWith,
        detail: `Key (secret)=(${SECRET})`,
      });
    }
  };
  return {
    rows,
    async createSecret({ secret }) {
      fail();
      const id = crypto.randomUUID();
      rows.set(id, secret);
      return id;
    },
    async readSecret(id) {
      fail();
      return rows.get(id) ?? null;
    },
    async deleteSecret(id) {
      fail();
      return rows.delete(id);
    },
  };
}

describe("VaultSecretStore", () => {
  it("stores, reads and deletes a secret through the vault functions", async () => {
    const vault = fakeVaultSql();
    const store = new VaultSecretStore(vault);

    const put = await store.put({ name: "project:p1:github", value: new SecretValue(SECRET) });
    if (!put.ok) throw new Error("put failed");
    expect(vault.rows.get(put.value)).toBe(SECRET);

    const read = await store.get(put.value);
    expect(read.ok && read.value.reveal()).toBe(SECRET);

    expect(await store.delete(put.value)).toEqual({ ok: true, value: undefined });
    expect(await store.get(put.value)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("returns not_found when deleting an unknown secret", async () => {
    const store = new VaultSecretStore(fakeVaultSql());
    expect(await store.delete(crypto.randomUUID())).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("rejects an empty name without touching the vault", async () => {
    const vault = fakeVaultSql();
    const result = await new VaultSecretStore(vault).put({
      name: " ",
      value: new SecretValue(SECRET),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    expect(vault.rows.size).toBe(0);
  });

  it.each([
    ["23505", "conflict"],
    ["42501", "forbidden"],
    ["08006", "unavailable"],
  ])("maps Postgres error %s to %s without leaking the secret", async (pgCode, code) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await new VaultSecretStore(fakeVaultSql(pgCode)).put({
      name: "project:p1:github",
      value: new SecretValue(SECRET),
    });
    expect(result).toMatchObject({ ok: false, error: { code } });
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
