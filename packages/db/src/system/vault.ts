import { sql } from "drizzle-orm";
import type { Database } from "../client";
import { withServiceRole } from "../context";

/**
 * Accès SQL au coffre (Supabase Vault) via les fonctions `private.vault_*` (D-006).
 * Code système : à n'utiliser que par l'adaptateur du port SecretStore, côté serveur.
 * Les erreurs Postgres sont propagées telles quelles ; l'appelant n'en lit que le code (pgErrorCode).
 */
export type VaultSql = {
  createSecret(input: { name: string; secret: string; description: string }): Promise<string>;
  readSecret(secretId: string): Promise<string | null>;
  deleteSecret(secretId: string): Promise<boolean>;
};

type Row = Record<string, unknown>;

function firstValue(rows: Row[], column: string): unknown {
  return rows[0]?.[column];
}

export function createVaultSql(db: Database): VaultSql {
  return {
    async createSecret({ name, secret, description }) {
      const rows = await withServiceRole(db, (tx) =>
        tx.execute<Row>(
          sql`select private.vault_create_secret(${name}, ${secret}, ${description}) as id`,
        ),
      );
      return String(firstValue(rows, "id"));
    },
    async readSecret(secretId) {
      const rows = await withServiceRole(db, (tx) =>
        tx.execute<Row>(sql`select private.vault_read_secret(${secretId}::uuid) as secret`),
      );
      const value = firstValue(rows, "secret");
      return typeof value === "string" ? value : null;
    },
    async deleteSecret(secretId) {
      const rows = await withServiceRole(db, (tx) =>
        tx.execute<Row>(sql`select private.vault_delete_secret(${secretId}::uuid) as deleted`),
      );
      return firstValue(rows, "deleted") === true;
    },
  };
}
