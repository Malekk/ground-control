import { describe, expect, it } from "vitest";
import { parseSupabaseConfig } from "./config";

describe("parseSupabaseConfig", () => {
  it("reads the project URL and publishable key", () => {
    expect(
      parseSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_x",
      }),
    ).toEqual({
      ok: true,
      config: { url: "https://abc.supabase.co", anonKey: "sb_publishable_x" },
    });
  });

  it("lists missing or invalid variables", () => {
    const result = parseSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "not a url" });
    expect(result).toEqual({
      ok: false,
      missing: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    });
  });
});
