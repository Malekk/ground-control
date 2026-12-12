import { z } from "zod";
import { idSchema } from "./common.js";

/** Statuts alignés sur l'enum `spec_status` de la base. */
export const specStatusSchema = z.enum(["draft", "approved", "archived"]);
export type SpecStatus = z.infer<typeof specStatusSchema>;

const nonEmptyText = z.string().trim().min(1);

export const SPEC_LIMITS = {
  maxTitleLength: 120,
  maxGoals: 7,
  maxFeatures: 30,
} as const;

export const featurePrioritySchema = z.enum(["must", "should", "could"]);
export type FeaturePriority = z.infer<typeof featurePrioritySchema>;

export const specFeatureSchema = z.object({
  /** Identifiant stable dans la spec (ex. « F1 »), repris par les évals et le planificateur. */
  id: z.string().regex(/^[A-Za-z0-9_-]{1,20}$/, "identifiant attendu : lettres, chiffres, - ou _"),
  title: nonEmptyText,
  description: nonEmptyText,
  priority: featurePrioritySchema,
});
export type SpecFeature = z.infer<typeof specFeatureSchema>;

export const stackItemSchema = z.object({
  name: nonEmptyText,
  reason: nonEmptyText,
});
export type StackItem = z.infer<typeof stackItemSchema>;

/** Contenu structuré d'une spec produit (colonne `specs.content`, D-007). */
export const specContentSchema = z.object({
  title: nonEmptyText.max(SPEC_LIMITS.maxTitleLength),
  /** Problème et public visé, 1 à 3 phrases. */
  summary: nonEmptyText,
  goals: z.array(nonEmptyText).min(1).max(SPEC_LIMITS.maxGoals),
  features: z
    .array(specFeatureSchema)
    .min(1)
    .max(SPEC_LIMITS.maxFeatures)
    .refine(
      (features) => new Set(features.map((feature) => feature.id)).size === features.length,
      "les identifiants de fonctionnalités doivent être uniques",
    ),
  constraints: z.array(nonEmptyText),
  stack: z.array(stackItemSchema),
  outOfScope: z.array(nonEmptyText),
  /** Doit être vide pour pouvoir valider la spec. */
  openQuestions: z.array(nonEmptyText),
});
export type SpecContent = z.infer<typeof specContentSchema>;

export const specSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  /** Numéro de version, unique par projet (D-004, D-008). */
  version: z.number().int().positive(),
  title: nonEmptyText,
  status: specStatusSchema,
  content: specContentSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Spec = z.infer<typeof specSchema>;
