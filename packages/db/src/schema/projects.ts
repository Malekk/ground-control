import { sql } from "drizzle-orm";
import { index, pgEnum, pgPolicy, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid } from "drizzle-orm/supabase";
import { createdAt, id, updatedAt } from "./columns.js";
import { users } from "./users.js";

/** Un projet en pause ne lance plus d'exécution (bouton d'arrêt, D-018). */
export const projectStatus = pgEnum("project_status", ["active", "paused"]);

/** Fournisseurs d'IA proposés pour un projet (D-016). */
export const llmProvider = pgEnum("llm_provider", ["anthropic", "openai", "deepseek"]);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Dépôt GitHub du produit, au format « propriétaire/nom ». */
    repositoryFullName: text("repository_full_name"),
    /** Branche principale du dépôt (D-003). */
    defaultBranch: text("default_branch").notNull().default("main"),
    status: projectStatus("status").notNull().default("active"),
    /** Fournisseur et modèle d'IA utilisés par les agents du projet (D-016). */
    llmProvider: llmProvider("llm_provider").notNull().default("anthropic"),
    llmModel: text("llm_model").notNull().default("claude-opus-5-5"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("projects_owner_id_idx").on(table.ownerId),
    pgPolicy("projects_owner_all", {
      for: "all",
      to: authenticatedRole,
      using: sql`${table.ownerId} = ${authUid}`,
      withCheck: sql`${table.ownerId} = ${authUid}`,
    }),
  ],
);
