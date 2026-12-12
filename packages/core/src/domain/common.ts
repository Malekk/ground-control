import { z } from "zod";

export const idSchema = z.uuid();
export type Id = z.infer<typeof idSchema>;

/** Niveau de risque d'un ticket ou d'une PR. */
export const riskLevelSchema = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof riskLevelSchema>;

/** Dépôt GitHub au format « propriétaire/nom ». */
export const repositoryFullNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, "format attendu : propriétaire/nom");
