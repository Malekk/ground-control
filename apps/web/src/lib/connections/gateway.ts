import { findOwnedProjectName, listConnections } from "@ground-control/db";
import { createConnection, deleteConnection } from "@ground-control/db/system";
import { isE2ETestMode } from "../e2e/test-mode";
import { getDatabase } from "../server/database";
import { createFakeConnectionGateway } from "./fake-connection-gateway";
import type { ConnectionGateway } from "./use-cases";

/** Passerelle réelle : RLS pour la lecture, fonctions SQL du coffre pour l'écriture (D-005, D-006). */
function createDatabaseConnectionGateway(): ConnectionGateway {
  return {
    findProjectName: (userId, projectId) => findOwnedProjectName(getDatabase(), userId, projectId),
    list: (userId, projectId) => listConnections(getDatabase(), userId, projectId),
    create: (input) => createConnection(getDatabase(), input),
    remove: (input) => deleteConnection(getDatabase(), input),
  };
}

// Mode e2e : projet fictif appartenant à l'utilisateur du faux Supabase Auth.
export const E2E_PROJECT_ID = "00000000-0000-4000-8000-0000000000aa";
const E2E_USER_ID = "00000000-0000-4000-8000-000000000001";
let e2eGateway: ConnectionGateway | null = null;

export function getConnectionGateway(): ConnectionGateway {
  if (!isE2ETestMode()) return createDatabaseConnectionGateway();
  e2eGateway ??= createFakeConnectionGateway(
    { [E2E_PROJECT_ID]: E2E_USER_ID },
    { [E2E_PROJECT_ID]: "Projet e2e" },
  ).gateway;
  return e2eGateway;
}
