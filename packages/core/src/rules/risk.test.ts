import { describe, expect, it } from "vitest";
import { DEFAULT_FORBIDDEN_PATHS } from "../domain/policy.js";
import { effectiveRisk, maxRisk } from "./risk.js";

describe("effectiveRisk", () => {
  const small = { changedFiles: ["src/a.ts"], changedLines: 120 };

  it.each([
    ["low", small, "low"],
    ["medium", small, "medium"],
    ["low", { ...small, changedLines: 400 }, "low"],
    ["low", { ...small, changedLines: 401 }, "medium"],
    ["high", { ...small, changedLines: 401 }, "high"],
    ["low", { changedFiles: ["vercel.json"], changedLines: 2 }, "high"],
  ] as const)("ticket %s with %o → %s", (ticketRisk, pr, expected) => {
    expect(effectiveRisk(ticketRisk, pr, DEFAULT_FORBIDDEN_PATHS)).toBe(expected);
  });

  it("maxRisk returns the highest level", () => {
    expect(maxRisk()).toBe("low");
    expect(maxRisk("low", "high", "medium")).toBe("high");
  });
});
