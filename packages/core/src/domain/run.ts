import { z } from "zod";
import { idSchema } from "./common.js";

/** Statuts alignés sur l'enum `run_status` de la base. */
export const runStatusSchema = z.enum(["queued", "running", "succeeded", "failed", "cancelled"]);
export type RunStatus = z.infer<typeof runStatusSchema>;

/** Exécution d'un agent dans la CI du dépôt produit. */
export const runSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  ticketId: idSchema.nullable(),
  agent: z.string().trim().min(1),
  model: z.string().nullable(),
  /** Numéro de tentative, à partir de 1 (D-022). */
  attempt: z.number().int().positive(),
  status: runStatusSchema,
  externalId: z.string().nullable(),
  inputTokens: z.number().int().nonnegative().nullable(),
  outputTokens: z.number().int().nonnegative().nullable(),
  /** Coût en micro-dollars entiers (D-015). */
  costMicroUsd: z.number().int().nonnegative().nullable(),
  pullRequestUrl: z.url().nullable(),
  startedAt: z.date().nullable(),
  finishedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Run = z.infer<typeof runSchema>;
