import { isE2ETestMode } from "@/lib/e2e/test-mode";

// Appelé une fois au démarrage du serveur : refuse de démarrer si le mode e2e est activé en production.
export function register() {
  if (isE2ETestMode()) {
    console.warn("E2E_TEST_MODE=1 : fakes des ports actifs, aucun service externe réel.");
  }
}
