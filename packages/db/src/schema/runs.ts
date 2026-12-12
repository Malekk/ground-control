import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns.js";
import { projectOwnerPolicy } from "./project-scoped.js";
import { projects } from "./projects.js";
import { tickets } from "./tickets.js";

export const runStatus = pgEnum("run_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);

/** Exécution d'un agent (dans la CI du dépôt produit). */
export const runs = pgTable(
  "runs",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ticketId: uuid("ticket_id").references(() => tickets.id, { onDelete: "set null" }),
    agent: text("agent").notNull(),
    status: runStatus("status").notNull().default("queued"),
    /** Identifiant de l'exécution chez le fournisseur (ex. run GitHub Actions). */
    externalId: text("external_id"),
    /** Modèle d'IA utilisé (D-016). */
    model: text("model"),
    /** Numéro de tentative pour un même ticket, à partir de 1. */
    attempt: integer("attempt").notNull().default(1),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** Coût en micro-dollars US, toujours entier : jamais de flottant pour un montant (D-015). */
    costMicroUsd: bigint("cost_micro_usd", { mode: "number" }).notNull().default(0),
    pullRequestUrl: text("pull_request_url"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("runs_project_id_idx").on(table.projectId),
    index("runs_ticket_id_idx").on(table.ticketId),
    check("runs_attempt_positive", sql`${table.attempt} >= 1`),
    check(
      "runs_usage_non_negative",
      sql`${table.inputTokens} >= 0 and ${table.outputTokens} >= 0 and ${table.costMicroUsd} >= 0`,
    ),
    projectOwnerPolicy("runs", table.projectId),
  ],
);
