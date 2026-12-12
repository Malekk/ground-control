import { z } from "zod";
import { llmProviderNameSchema } from "../ports/llm-provider.js";
import { idSchema, repositoryFullNameSchema } from "./common.js";

/** Projet actif ou en pause (bouton d'arrêt, D-018). */
export const projectStatusSchema = z.enum(["active", "paused"]);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const projectSchema = z.object({
  id: idSchema,
  ownerId: idSchema,
  name: z.string().trim().min(1),
  status: projectStatusSchema,
  /** Un projet = un dépôt (D-003). */
  repositoryFullName: repositoryFullNameSchema.nullable(),
  defaultBranch: z.string().min(1),
  /** Fournisseur et modèle IA du projet (D-016). */
  llmProvider: llmProviderNameSchema,
  llmModel: z.string().min(1),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Project = z.infer<typeof projectSchema>;
