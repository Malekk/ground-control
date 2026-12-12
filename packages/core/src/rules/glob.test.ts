import { describe, expect, it } from "vitest";
import { DEFAULT_FORBIDDEN_PATHS } from "../domain/policy.js";
import { findMatchingPaths, matchesGlob } from "./glob.js";

describe("matchesGlob", () => {
  it.each([
    [".github/**", ".github/workflows/ci.yml", true],
    [".github/**", ".github", true],
    [".github/**", "src/.github/x", false],
    ["**/migrations/**", "packages/db/migrations/0000_init.sql", true],
    ["**/migrations/**", "migrations/0001.sql", true],
    ["**/migrations/**", "src/migrations.ts", false],
    ["**/.env*", ".env", true],
    ["**/.env*", "apps/web/.env.local", true],
    ["**/.env*", "apps/web/env.ts", false],
    ["vercel.json", "vercel.json", true],
    ["vercel.json", "apps/web/vercel.json", false],
    ["vercel.json", "vercelxjson", false],
    ["src/*.ts", "src/index.ts", true],
    ["src/*.ts", "src/lib/index.ts", false],
    ["src/**/*.ts", "src/index.ts", true],
    ["src/**/*.ts", "src/a/b/index.ts", true],
    ["CODEOWNERS", "./CODEOWNERS", true],
  ])("%s on %s → %s", (pattern, path, expected) => {
    expect(matchesGlob(pattern, path)).toBe(expected);
  });
});

describe("findMatchingPaths", () => {
  it("returns the changed paths that hit the default forbidden list", () => {
    const changed = ["src/app.ts", ".github/workflows/ci.yml", "packages/db/migrations/1.sql"];
    expect(findMatchingPaths(DEFAULT_FORBIDDEN_PATHS, changed)).toEqual([
      ".github/workflows/ci.yml",
      "packages/db/migrations/1.sql",
    ]);
  });
});
