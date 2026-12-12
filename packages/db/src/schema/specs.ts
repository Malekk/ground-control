import { index, integer, jsonb, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns.js";
import { projectOwnerPolicy } from "./project-scoped.js";
import { projects } from "./projects.js";

export const specStatus = pgEnum("spec_status", ["draft", "approved", "archived"]);

export const specs = pgTable(
  "specs",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Numéro de version dans le projet : chaque mise à jour par l'IA crée une version (D-008). */
    version: integer("version").notNull().default(1),
    status: specStatus("status").notNull().default("draft"),
    /** Spec structurée, validée par un schéma Zod côté domaine. */
    content: jsonb("content").notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("specs_project_id_idx").on(table.projectId),
    unique("specs_project_version_key").on(table.projectId, table.version),
    projectOwnerPolicy("specs", table.projectId),
  ],
);
