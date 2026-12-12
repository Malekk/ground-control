import { z } from "zod";
import { idSchema, riskLevelSchema } from "./common.js";

/** Chemins interdits par défaut : workflows CI, migrations, configuration sensible. */
export const DEFAULT_FORBIDDEN_PATHS = [
  ".github/workflows/**",
  "**/migrations/**",
  "**/.env*",
] as const;

/** Règles fixées par l'humain pour un projet (colonne `policies.rules`). */
export const policyRulesSchema = z.object({
  /** Niveaux de risque mergeables automatiquement. Faible seulement par défaut. */
  autoMergeRiskLevels: z.array(riskLevelSchema).default(["low"]),
  /** Motifs glob de chemins dont la modification impose une validation humaine. */
  forbiddenPaths: z.array(z.string().min(1)).default([...DEFAULT_FORBIDDEN_PATHS]),
  /** Plafond de coût mensuel en dollars ; `null` = aucun plafond. */
  monthlyCostCapUsd: z.number().nonnegative().nullable().default(null),
  /** Commandes autorisées pour l'agent dans la CI. */
  commandAllowlist: z.array(z.string().min(1)).default([]),
  /** Projet en pause (bouton d'arrêt). */
  paused: z.boolean().default(false),
});
export type PolicyRules = z.infer<typeof policyRulesSchema>;

export const policySchema = z.object({
  id: idSchema,
  projectId: idSchema,
  rules: policyRulesSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Policy = z.infer<typeof policySchema>;
