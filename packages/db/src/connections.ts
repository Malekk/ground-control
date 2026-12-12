import { asc, eq } from "drizzle-orm";
import type { Database } from "./client";
import { withUserContext } from "./context";
import { connections } from "./schema/connections";
import { projects } from "./schema/projects";

/** Vue d'une connexion pour l'interface : jamais le secret, seulement ses 4 derniers caractères. */
export type ConnectionSummary = {
  id: string;
  provider: (typeof connections.$inferSelect)["provider"];
  label: string | null;
  secretHint: string;
  createdAt: Date;
};

/** Connexions d'un projet, lues avec la RLS de l'utilisateur (D-005). */
export function listConnections(
  db: Database,
  userId: string,
  projectId: string,
): Promise<ConnectionSummary[]> {
  return withUserContext(db, userId, (tx) =>
    tx
      .select({
        id: connections.id,
        provider: connections.provider,
        label: connections.label,
        secretHint: connections.secretHint,
        createdAt: connections.createdAt,
      })
      .from(connections)
      .where(eq(connections.projectId, projectId))
      .orderBy(asc(connections.provider)),
  );
}

/** Nom du projet s'il appartient à l'utilisateur (RLS), sinon `null`. */
export async function findOwnedProjectName(
  db: Database,
  userId: string,
  projectId: string,
): Promise<string | null> {
  const rows = await withUserContext(db, userId, (tx) =>
    tx.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId)).limit(1),
  );
  return rows[0]?.name ?? null;
}
