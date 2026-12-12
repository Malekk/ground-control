import { err, ok, type Result } from "@ground-control/core";
import { sql } from "drizzle-orm";
import type { Database } from "../client";
import { withServiceRole } from "../context";
import type { connectionProvider } from "../schema/connections";
import { pgErrorCode } from "./pg-error";

export type ConnectionProvider = (typeof connectionProvider.enumValues)[number];

/** Erreurs attendues ; les messages sont fixes et ne contiennent jamais de donnée saisie. */
export type ConnectionWriteError = {
  code: "conflict" | "forbidden" | "invalid_request" | "unavailable";
  message: string;
};

const errors: Record<ConnectionWriteError["code"], string> = {
  conflict: "une connexion existe déjà pour ce fournisseur",
  forbidden: "projet introuvable",
  invalid_request: "secret invalide",
  unavailable: "coffre de secrets indisponible",
};

function toWriteError(error: unknown): ConnectionWriteError {
  switch (pgErrorCode(error)) {
    case "23505":
      return { code: "conflict", message: errors.conflict };
    case "42501":
      return { code: "forbidden", message: errors.forbidden };
    case "22023":
    case "22P02":
      return { code: "invalid_request", message: errors.invalid_request };
    default:
      return { code: "unavailable", message: errors.unavailable };
  }
}

/**
 * Crée une connexion : secret dans Vault, ligne `connections` et événement `connection.added`,
 * dans une seule transaction (fonction `private.create_connection`). Code système (D-005).
 */
export async function createConnection(
  db: Database,
  input: {
    userId: string;
    projectId: string;
    provider: ConnectionProvider;
    label: string | null;
    secret: string;
  },
): Promise<Result<{ connectionId: string }, ConnectionWriteError>> {
  try {
    const rows = await withServiceRole(db, (tx) =>
      tx.execute<{ id: string }>(sql`
        select private.create_connection(
          ${input.userId}::uuid, ${input.projectId}::uuid,
          ${input.provider}::public.connection_provider, ${input.label}, ${input.secret}
        ) as id
      `),
    );
    const id = rows[0]?.id;
    return id ? ok({ connectionId: id }) : err(toWriteError(null));
  } catch (error) {
    return err(toWriteError(error));
  }
}

/**
 * Supprime une connexion et son secret dans la même transaction, avec l'événement
 * `connection.removed`. `false` si la connexion n'existe pas ou n'appartient pas à l'utilisateur.
 */
export async function deleteConnection(
  db: Database,
  input: { userId: string; connectionId: string },
): Promise<Result<{ deleted: boolean }, ConnectionWriteError>> {
  try {
    const rows = await withServiceRole(db, (tx) =>
      tx.execute<{ deleted: boolean }>(sql`
        select private.delete_connection(${input.userId}::uuid, ${input.connectionId}::uuid) as deleted
      `),
    );
    return ok({ deleted: rows[0]?.deleted === true });
  } catch (error) {
    return err(toWriteError(error));
  }
}
