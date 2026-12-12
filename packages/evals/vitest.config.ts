import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Le rapporteur détaillé affiche le tableau des scores, même quand tout passe.
    reporters: ["verbose"],
  },
});
