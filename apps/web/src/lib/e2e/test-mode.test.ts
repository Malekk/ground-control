import { describe, expect, it } from "vitest";
import { isE2ETestMode, resolveE2ETestMode } from "./test-mode";

describe("resolveE2ETestMode", () => {
  it("is off unless E2E_TEST_MODE is exactly 1", () => {
    expect(resolveE2ETestMode({})).toEqual({ ok: true, value: false });
    expect(resolveE2ETestMode({ E2E_TEST_MODE: "true" })).toEqual({ ok: true, value: false });
  });

  it("is on in local development", () => {
    expect(resolveE2ETestMode({ E2E_TEST_MODE: "1", NODE_ENV: "development" })).toEqual({
      ok: true,
      value: true,
    });
  });

  it.each([
    [{ VERCEL_ENV: "production" }],
    [{ VERCEL_ENV: "preview" }],
    [{ VERCEL: "1" }],
    [{ VERCEL: "1", VERCEL_ENV: "development" }],
    [{ NODE_ENV: "production" }],
  ])("is refused on a deployed or production environment %j", (environment) => {
    const result = resolveE2ETestMode({ E2E_TEST_MODE: "1", ...environment });
    expect(result).toMatchObject({ ok: false, error: { code: "e2e_mode_in_production" } });
  });
});

describe("isE2ETestMode", () => {
  it("prevents the server from starting in production", () => {
    expect(() => isE2ETestMode({ E2E_TEST_MODE: "1", VERCEL_ENV: "production" })).toThrow(
      /interdit hors développement local/,
    );
  });

  it("lets production start without the e2e mode", () => {
    expect(isE2ETestMode({ VERCEL_ENV: "production" })).toBe(false);
  });
});
