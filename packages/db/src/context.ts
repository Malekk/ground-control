import { sql } from "drizzle-orm";
import type { Database } from "./client";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Exécute `fn` pour un utilisateur, avec la RLS réellement appliquée (D-005) :
 * transaction, `set local role authenticated` et claims JWT posés comme le ferait l'API Supabase.
 */
export function withUserContext<T>(
  db: Database,
  userId: string,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true)`);
    await tx.execute(sql`set local role authenticated`);
    return fn(tx);
  });
}

/**
 * Code système uniquement (D-005) : exécute `fn` sous le rôle `service_role`, seul autorisé à appeler
 * les fonctions du coffre (schéma `private`).
 */
export function withServiceRole<T>(db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role service_role`);
    return fn(tx);
  });
}
