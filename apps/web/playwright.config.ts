import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout. Aucun service réel : Supabase Auth est remplacé par un faux serveur local
// (e2e/fake-supabase), vers lequel l'application est pointée par ses variables d'environnement.
const appPort = 3100;
const fakeSupabasePort = 54329;
const fakeSupabaseUrl = `http://127.0.0.1:${fakeSupabasePort}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${appPort}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/fake-supabase/server.ts",
      url: `${fakeSupabaseUrl}/health`,
      env: { FAKE_SUPABASE_PORT: String(fakeSupabasePort) },
      reuseExistingServer: false,
    },
    {
      command: `next dev --port ${appPort}`,
      url: `http://localhost:${appPort}/login`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: fakeSupabaseUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_e2e_fake",
        NEXT_TELEMETRY_DISABLED: "1",
        E2E_TEST_MODE: "1",
      },
    },
  ],
});
