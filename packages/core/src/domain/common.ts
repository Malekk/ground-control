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

/** Montant en micro-dollars entiers (1 USD = 1 000 000), jamais en flottant (D-015). */
export const microUsdSchema = z.number().int().nonnegative();
export type MicroUsd = z.infer<typeof microUsdSchema>;

export const MICRO_USD_PER_USD = 1_000_000;

/** Convertit des dollars en micro-dollars entiers (arrondi au plus proche). */
export const usdToMicroUsd = (usd: number): MicroUsd => Math.round(usd * MICRO_USD_PER_USD);
