import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns.js";
import { projectOwnerPolicy } from "./project-scoped.js";
import { projects } from "./projects.js";
import { specs } from "./specs.js";

export const ticketStatus = pgEnum("ticket_status", [
  "todo",
  "in_progress",
  "in_review",
  "done",
  "cancelled",
]);

/** Niveau de risque d'un ticket (D-010). */
export const riskLevel = pgEnum("risk_level", ["low", "medium", "high"]);

const emptyTextArray = sql`'{}'::text[]`;

export const tickets = pgTable(
  "tickets",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    specId: uuid("spec_id").references(() => specs.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    status: ticketStatus("status").notNull().default("todo"),
    /** Par défaut `medium` : validation humaine obligatoire tant que le risque n'est pas revu. */
    risk: riskLevel("risk").notNull().default("medium"),
    acceptanceCriteria: text("acceptance_criteria").array().notNull().default(emptyTextArray),
    /** Clés (`plan_key`) des tickets du même plan dont celui-ci dépend (D-009). */
    dependsOn: text("depends_on").array().notNull().default(emptyTextArray),
    /** Chemins ou globs indicatifs touchés par le ticket. */
    files: text("files").array().notNull().default(emptyTextArray),
    /** Ordre dans le plan. */
    position: integer("position").notNull().default(0),
    /** Clé locale au plan (« T1 », « T2 »…), unique pour une spec. */
    planKey: text("plan_key"),
    /** Identifiant chez le fournisseur de tickets (ex. numéro d'issue GitHub). */
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("tickets_project_id_idx").on(table.projectId),
    index("tickets_spec_id_idx").on(table.specId),
    unique("tickets_spec_plan_key_key").on(table.specId, table.planKey),
    projectOwnerPolicy("tickets", table.projectId),
  ],
);
