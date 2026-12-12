import { z } from "zod";
import { llmProviderNameSchema } from "../ports/llm-provider.js";
import { idSchema, microUsdSchema, riskLevelSchema } from "./common.js";
import { projectPolicySchema } from "./policy.js";

/** Auteur d'un événement (colonnes `actor_type` / `actor_id`, D-019). */
export const actorTypeSchema = z.enum(["human", "agent", "system"]);
export type ActorType = z.infer<typeof actorTypeSchema>;

/** Auteur d'une action : `actorId` est `null` pour le système. */
export type Actor = { actorType: ActorType; actorId: string | null };

const connectionProviderSchema = z.enum(["github", "vercel", "anthropic", "openai", "deepseek"]);
const reason = z.string().trim().min(1);

/**
 * Types d'événements et schéma de leur `payload` (liste fermée, D-019).
 * Jamais de secret ni de prompt complet dans un payload.
 */
const eventVariants = [
  z.object({ type: z.literal("project.created"), payload: z.object({ name: z.string() }) }),
  z.object({ type: z.literal("project.paused"), payload: z.object({ reason }) }),
  z.object({ type: z.literal("project.resumed"), payload: z.object({ reason }) }),
  z.object({
    type: z.literal("policy.updated"),
    payload: z.object({ before: projectPolicySchema, after: projectPolicySchema }),
  }),
  z.object({
    type: z.literal("connection.added"),
    payload: z.object({ provider: connectionProviderSchema, label: z.string().nullable() }),
  }),
  z.object({
    type: z.literal("connection.removed"),
    payload: z.object({ provider: connectionProviderSchema }),
  }),
  z.object({
    type: z.literal("connection.invalid"),
    payload: z.object({ provider: connectionProviderSchema, reason }),
  }),
  z.object({
    type: z.literal("spec.version_created"),
    payload: z.object({ specId: idSchema, version: z.number().int().positive() }),
  }),
  z.object({
    type: z.literal("spec.approved"),
    payload: z.object({ specId: idSchema, version: z.number().int().positive() }),
  }),
  z.object({
    type: z.literal("plan.generated"),
    payload: z.object({ specId: idSchema, ticketCount: z.number().int().positive() }),
  }),
  z.object({
    type: z.literal("ticket.created"),
    payload: z.object({ ticketId: idSchema, externalId: z.string(), externalUrl: z.url() }),
  }),
  z.object({ type: z.literal("ticket.ready"), payload: z.object({ ticketId: idSchema }) }),
  z.object({
    type: z.literal("run.started"),
    payload: z.object({
      runId: idSchema,
      ticketId: idSchema,
      attempt: z.number().int().positive(),
    }),
  }),
  z.object({
    type: z.literal("run.finished"),
    payload: z.object({
      runId: idSchema,
      status: z.enum(["succeeded", "failed"]),
      durationMs: z.number().int().nonnegative(),
      costMicroUsd: microUsdSchema,
      pullRequestUrl: z.url().nullable(),
    }),
  }),
  z.object({ type: z.literal("run.cancelled"), payload: z.object({ runId: idSchema, reason }) }),
  z.object({
    type: z.literal("merge.decided"),
    payload: z.object({
      pullRequestNumber: z.number().int().positive(),
      decision: z.enum(["merge", "wait"]),
      risk: riskLevelSchema,
      reason,
    }),
  }),
  z.object({
    type: z.literal("deploy.status_changed"),
    payload: z.object({
      deploymentId: z.string(),
      commitSha: z.string(),
      status: z.enum(["pending", "succeeded", "failed", "cancelled"]),
    }),
  }),
  z.object({
    type: z.literal("llm.call"),
    payload: z.object({
      provider: llmProviderNameSchema,
      model: z.string(),
      purpose: z.string(),
      inputTokens: z.number().int().nonnegative(),
      outputTokens: z.number().int().nonnegative(),
      costMicroUsd: microUsdSchema,
      durationMs: z.number().int().nonnegative(),
    }),
  }),
  z.object({
    type: z.literal("budget.alert"),
    payload: z.object({ spentMicroUsd: microUsdSchema, budgetMicroUsd: microUsdSchema }),
  }),
  z.object({
    type: z.literal("budget.exceeded"),
    payload: z.object({ spentMicroUsd: microUsdSchema, budgetMicroUsd: microUsdSchema }),
  }),
  z.object({ type: z.literal("system.daily_tick"), payload: z.object({}) }),
] as const;

/** Type et payload d'un événement, en union discriminée sur `type`. */
export const eventBodySchema = z.discriminatedUnion("type", eventVariants);
export type EventBody = z.infer<typeof eventBodySchema>;
export type EventType = EventBody["type"];
export const EVENT_TYPES: readonly EventType[] = eventVariants.map(
  (variant) => variant.shape.type.value,
);

const eventContextSchema = z.object({
  projectId: idSchema,
  runId: idSchema.nullable(),
  actorType: actorTypeSchema,
  /** Utilisateur, agent ou tâche à l'origine de l'événement ; `null` pour le système. */
  actorId: z.string().nullable(),
});

/**
 * Événement du journal. La table `events` est en ajout seul : le domaine ne
 * propose donc aucune opération de modification ou de suppression.
 */
export const eventSchema = z.intersection(
  eventContextSchema.extend({
    /** Identifiant séquentiel attribué par la base. */
    id: z.bigint(),
    createdAt: z.date(),
  }),
  eventBodySchema,
);
export type Event = z.infer<typeof eventSchema>;

/** Données nécessaires pour ajouter un événement au journal. */
export const newEventSchema = z.intersection(eventContextSchema, eventBodySchema);
export type NewEvent = z.infer<typeof newEventSchema>;
