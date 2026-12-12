import { describe, expect, it } from "vitest";
import { createFakeAuthClient } from "./fake-auth-client";
import { completeSignIn, signOutUser, startGitHubSignIn } from "./sign-in";

describe("startGitHubSignIn", () => {
  it("asks Supabase for a GitHub authorization URL that comes back to the callback", async () => {
    const auth = createFakeAuthClient({ oauthUrl: "https://supabase.test/auth/v1/authorize?x" });
    const result = await startGitHubSignIn(auth, { origin: "https://gc.test", next: "/chat" });

    expect(result).toEqual({
      ok: true,
      value: { url: "https://supabase.test/auth/v1/authorize?x" },
    });
    expect(auth.calls[0]?.args[0]).toEqual({
      provider: "github",
      options: { redirectTo: "https://gc.test/auth/callback?next=%2Fchat" },
    });
  });

  it("never forwards an external redirect target", async () => {
    const auth = createFakeAuthClient({ oauthUrl: "https://supabase.test/authorize" });
    await startGitHubSignIn(auth, { origin: "https://gc.test", next: "//evil.example" });
    expect(auth.calls[0]?.args[0]).toMatchObject({
      options: { redirectTo: "https://gc.test/auth/callback?next=%2Fprojects" },
    });
  });

  it("returns a typed error when the provider fails", async () => {
    const result = await startGitHubSignIn(createFakeAuthClient({ failWith: "disabled" }), {
      origin: "https://gc.test",
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "provider_unavailable", message: "disabled" },
    });
  });
});

describe("completeSignIn", () => {
  it("exchanges the code, with the PKCE flow id when present", async () => {
    const auth = createFakeAuthClient();
    expect(await completeSignIn(auth, { code: "abc", flowId: "f1" })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(auth.calls[0]).toEqual({
      method: "exchangeCodeForSession",
      args: ["abc", { flowId: "f1" }],
    });
  });

  it("rejects a callback without code", async () => {
    const auth = createFakeAuthClient();
    expect(await completeSignIn(auth, { code: null })).toEqual({
      ok: false,
      error: { code: "missing_code", message: "Code OAuth absent" },
    });
    expect(auth.calls).toHaveLength(0);
  });

  it("returns a typed error when the exchange fails", async () => {
    const result = await completeSignIn(createFakeAuthClient({ failWith: "expired" }), {
      code: "abc",
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "code_exchange_failed", message: "expired" },
    });
  });
});

describe("signOutUser", () => {
  it("closes the session", async () => {
    const auth = createFakeAuthClient();
    expect(await signOutUser(auth)).toEqual({ ok: true, value: undefined });
    expect(auth.calls.map((call) => call.method)).toEqual(["signOut"]);
  });

  it("returns a typed error when Supabase fails", async () => {
    expect(await signOutUser(createFakeAuthClient({ failWith: "down" }))).toEqual({
      ok: false,
      error: { code: "sign_out_failed", message: "down" },
    });
  });
});
