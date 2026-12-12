import { z } from "zod";
import { idSchema } from "./common.js";

/** Chemins interdits par défaut (D-012). Glob limité à `*` et `**`. */
export const DEFAULT_FORBIDDEN_PATHS = [
  ".github/**",
  "**/migrations/**",
  "**/.env*",
  "vercel.json",
  "CODEOWNERS",
] as const;

/** Commandes autorisées par défaut pour l'agent, sous forme de préfixes (D-013). */
export const DEFAULT_ALLOWED_COMMANDS = [
  "pnpm install",
  "pnpm lint",
  "pnpm typecheck",
  "pnpm test",
  "pnpm build",
  "git status",
  "git diff",
  "git add",
  "git commit",
  "git checkout",
  "git push",
] as const;

/** Niveaux mergeables automatiquement : `high` n'est jamais autorisé (D-010). */
export const autoMergeLevelSchema = z.enum(["low", "medium"]);
export type AutoMergeLevel = z.infer<typeof autoMergeLevelSchema>;

/** Politique d'un projet (colonne `policies.rules`, D-014). */
export const projectPolicySchema = z.object({
  autoMerge: z
    .object({
      enabled: z.boolean().default(false),
      levels: z.array(autoMergeLevelSchema).default(["low"]),
    })
    .default({ enabled: false, levels: ["low"] }),
  forbiddenPaths: z.array(z.string().min(1)).default([...DEFAULT_FORBIDDEN_PATHS]),
  allowedCommands: z.array(z.string().min(1)).default([...DEFAULT_ALLOWED_COMMANDS]),
  /** Plafond mensuel en dollars (D-015). */
  monthlyBudgetUsd: z.number().nonnegative().default(20),
  /** Nombre total de tentatives d'exécution d'un ticket (D-022). */
  maxAttempts: z.number().int().positive().default(2),
  /** Pose automatique du libellé `ready` quand les dépendances sont terminées (D-021). */
  autoStart: z.boolean().default(false),
});
export type ProjectPolicy = z.infer<typeof projectPolicySchema>;

/** Politique par défaut d'un projet neuf : merge automatique désactivé (D-011). */
export const defaultProjectPolicy = (): ProjectPolicy => projectPolicySchema.parse({});

export const policySchema = z.object({
  id: idSchema,
  projectId: idSchema,
  rules: projectPolicySchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Policy = z.infer<typeof policySchema>;
