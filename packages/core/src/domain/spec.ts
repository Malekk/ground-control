import { z } from "zod";
import { idSchema } from "./common.js";

/** Statuts alignés sur l'enum `spec_status` de la base. */
export const specStatusSchema = z.enum(["draft", "approved", "archived"]);
export type SpecStatus = z.infer<typeof specStatusSchema>;

const nonEmptyText = z.string().trim().min(1);

export const specFeatureSchema = z.object({
  name: nonEmptyText,
  description: nonEmptyText,
});
export type SpecFeature = z.infer<typeof specFeatureSchema>;

/** Contenu structuré d'une spec produit (colonne `specs.content`). */
export const specContentSchema = z.object({
  summary: nonEmptyText,
  goals: z.array(nonEmptyText).min(1),
  features: z.array(specFeatureSchema).min(1),
  constraints: z.array(nonEmptyText),
  stack: z.array(nonEmptyText),
  outOfScope: z.array(nonEmptyText),
});
export type SpecContent = z.infer<typeof specContentSchema>;

export const specSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  title: nonEmptyText,
  status: specStatusSchema,
  content: specContentSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Spec = z.infer<typeof specSchema>;
