import { describe, expect, it } from "vitest";
import { SecretValue } from "../domain/secret-value.js";
import { FakeSecretStore } from "./fake-secret-store.js";

describe("FakeSecretStore", () => {
  it("stores a secret and returns it by reference", async () => {
    const store = new FakeSecretStore(() => "11111111-1111-4111-8111-111111111111");
    const put = await store.put({ name: "project:1:github", value: new SecretValue("token") });
    expect(put).toEqual({ ok: true, value: "11111111-1111-4111-8111-111111111111" });
    if (!put.ok) return;
    const got = await store.get(put.value);
    expect(got.ok && got.value.reveal()).toBe("token");
  });

  it("refuses a duplicate name", async () => {
    const store = new FakeSecretStore();
    await store.put({ name: "same", value: new SecretValue("a") });
    const second = await store.put({ name: "same", value: new SecretValue("b") });
    expect(second.ok === false && second.error.code).toBe("conflict");
  });

  it("deletes a secret", async () => {
    const store = new FakeSecretStore();
    const put = await store.put({ name: "x", value: new SecretValue("a") });
    if (!put.ok) throw new Error("put failed");
    expect(await store.delete(put.value)).toEqual({ ok: true, value: undefined });
    expect(store.size).toBe(0);
    const got = await store.get(put.value);
    expect(got.ok === false && got.error.code).toBe("not_found");
    const again = await store.delete(put.value);
    expect(again.ok === false && again.error.code).toBe("not_found");
  });

  it("rejects an empty name", async () => {
    const result = await new FakeSecretStore().put({ name: " ", value: new SecretValue("a") });
    expect(result.ok === false && result.error.code).toBe("invalid_request");
  });
});
