// Accès système, sans RLS (D-005) : webhooks, tâches planifiées, coffre de secrets.
// Ne jamais l'utiliser pour répondre directement à une requête utilisateur sans contrôle d'accès.
export {
  type ConnectionProvider,
  type ConnectionWriteError,
  createConnection,
  deleteConnection,
} from "./connections";
export { pgErrorCode } from "./pg-error";
export { createVaultSql, type VaultSql } from "./vault";
