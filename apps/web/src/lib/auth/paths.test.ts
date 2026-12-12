import { describe, expect, it } from "vitest";
import {
  DEFAULT_AFTER_LOGIN_PATH,
  decideAccess,
  isPublicPath,
  loginUrlFor,
  sanitizeRedirectPath,
} from "./paths";

describe("isPublicPath", () => {
  it("allows the home, login, auth callback and webhook routes", () => {
    for (const path of [
      "/",
      "/login",
      "/auth/callback",
      "/api/webhooks/github/p1",
      "/api/qstash/run",
      "/api/cron/daily",
    ]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("protects every other page", () => {
    for (const path of ["/projects", "/chat", "/projects/42", "/login-admin", "/api/other"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });
});

describe("sanitizeRedirectPath", () => {
  it("keeps an internal path with its query string", () => {
    expect(sanitizeRedirectPath("/projects/42?tab=runs")).toBe("/projects/42?tab=runs");
  });

  it.each([
    null,
    undefined,
    "",
    "projects",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "/\tevil",
    "/login",
    "/login?next=/chat",
  ])("falls back to the default page for %j", (candidate) => {
    expect(sanitizeRedirectPath(candidate)).toBe(DEFAULT_AFTER_LOGIN_PATH);
  });
});

describe("loginUrlFor", () => {
  it("remembers the requested page", () => {
    expect(loginUrlFor("/chat", "?id=1")).toBe("/login?next=%2Fchat%3Fid%3D1");
  });
});

describe("decideAccess", () => {
  it("sends a signed-out visitor of a protected page to the login page", () => {
    expect(decideAccess("/projects", "", false)).toEqual({
      type: "redirect",
      to: "/login?next=%2Fprojects",
    });
  });

  it("lets a signed-out visitor see public pages", () => {
    expect(decideAccess("/login", "", false)).toEqual({ type: "allow" });
    expect(decideAccess("/", "", false)).toEqual({ type: "allow" });
  });

  it("lets a signed-in user see protected pages", () => {
    expect(decideAccess("/chat", "", true)).toEqual({ type: "allow" });
  });

  it("sends a signed-in user away from the login page", () => {
    expect(decideAccess("/login", "", true)).toEqual({ type: "redirect", to: "/projects" });
  });
});
