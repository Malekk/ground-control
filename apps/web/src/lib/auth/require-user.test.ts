import { describe, expect, it } from "vitest";
import { createFakeAuthClient } from "./fake-auth-client";
import { requireUser, withAuthenticatedUser } from "./require-user";

class Redirected extends Error {}
const toLogin = (): never => {
  throw new Redirected("/login");
};

describe("requireUser", () => {
  it("returns the signed-in user", async () => {
    const auth = createFakeAuthClient({ user: { id: "u1", user_metadata: {} } });
    expect((await requireUser(auth, toLogin)).id).toBe("u1");
  });

  it("interrupts when nobody is signed in", async () => {
    await expect(requireUser(createFakeAuthClient(), toLogin)).rejects.toBeInstanceOf(Redirected);
  });

  it("interrupts when Supabase rejects the session", async () => {
    const auth = createFakeAuthClient({
      user: { id: "u1", user_metadata: {} },
      failWith: "expired",
    });
    await expect(requireUser(auth, toLogin)).rejects.toBeInstanceOf(Redirected);
  });
});

describe("withAuthenticatedUser", () => {
  it("runs the action for the signed-in user", async () => {
    const auth = createFakeAuthClient({ user: { id: "u1", user_metadata: {} } });
    const result = await withAuthenticatedUser(auth, async (user) => ({
      ok: true as const,
      value: user.id,
    }));
    expect(result).toEqual({ ok: true, value: "u1" });
  });

  it("returns a typed error without running the action when signed out", async () => {
    let called = false;
    const result = await withAuthenticatedUser(createFakeAuthClient(), async () => {
      called = true;
      return { ok: true as const, value: "done" };
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "unauthenticated", message: "Aucune session valide" },
    });
    expect(called).toBe(false);
  });
});
