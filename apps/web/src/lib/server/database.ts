import { createDatabase, type Database } from "@ground-control/db";
import { z } from "zod";

// Connexion Postgres, côté serveur uniquement, créée à la demande (jamais au build).
let database: Database | null = null;

export function getDatabase(): Database {
  if (database) return database;
  const parsed = z.string().min(1).safeParse(process.env.DATABASE_URL);
  if (!parsed.success) throw new Error("DATABASE_URL est requis côté serveur.");
  database = createDatabase(parsed.data);
  return database;
}
