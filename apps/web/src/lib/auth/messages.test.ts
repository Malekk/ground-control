import { describe, expect, it } from "vitest";
import { loginErrorMessage } from "./messages";

describe("loginErrorMessage", () => {
  it("shows nothing without error", () => {
    expect(loginErrorMessage(null)).toBeNull();
  });

  it("maps known errors and falls back for unknown ones", () => {
    expect(loginErrorMessage("missing_code")).toContain("interrompue");
    expect(loginErrorMessage("<script>")).toContain("échoué");
    expect(loginErrorMessage("toString")).toContain("échoué");
  });
});
