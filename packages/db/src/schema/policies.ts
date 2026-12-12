import { jsonb, pgTable, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns";
import { projectOwnerPolicy } from "./project-scoped";
import { projects } from "./projects";

/** Règles fixées par l'humain pour un projet (merge automatique, plafonds…). Une ligne par projet. */
export const policies = pgTable(
  "policies",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .unique()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Contenu validé par un schéma Zod côté domaine. */
    rules: jsonb("rules").notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [projectOwnerPolicy("policies", table.projectId)],
);
