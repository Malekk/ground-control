import { describe, expect, it } from "vitest";
import { createFakeAuthClient } from "./fake-auth-client";
import { getAuthenticatedUser, toAuthenticatedUser } from "./session";

describe("toAuthenticatedUser", () => {
  it("maps the GitHub metadata", () => {
    const user = toAuthenticatedUser({
      id: "u1",
      user_metadata: {
        user_name: "octocat",
        full_name: "The Octocat",
        avatar_url: "https://a/b.png",
      },
    });
    expect(user).toEqual({
      id: "u1",
      githubLogin: "octocat",
      displayName: "The Octocat",
      avatarUrl: "https://a/b.png",
    });
  });

  it("tolerates missing or malformed metadata", () => {
    expect(toAuthenticatedUser({ id: "u2", user_metadata: { user_name: 42 } })).toEqual({
      id: "u2",
      githubLogin: null,
      displayName: null,
      avatarUrl: null,
    });
  });
});

describe("getAuthenticatedUser", () => {
  it("returns the user validated by Supabase Auth", async () => {
    const auth = createFakeAuthClient({ user: { id: "u1", user_metadata: { user_name: "octo" } } });
    expect((await getAuthenticatedUser(auth))?.githubLogin).toBe("octo");
  });

  it("returns null without a valid session", async () => {
    expect(await getAuthenticatedUser(createFakeAuthClient())).toBeNull();
  });
});
