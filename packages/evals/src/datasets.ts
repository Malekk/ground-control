import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { llmProviderNameSchema, type MergeCandidate } from "@ground-control/core";
import { z } from "zod";

/** Sortie enregistrée d'un fournisseur pour une idée : spec puis plan, bruts (non validés). */
export const recordingSchema = z.object({
  provider: llmProviderNameSchema,
  model: z.string().min(1),
  spec: z.unknown(),
  plan: z.unknown(),
});
export type Recording = z.infer<typeof recordingSchema>;

export const expectedFeatureSchema = z.object({
  id: z.string().min(1),
  /** Une fonctionnalité est couverte si l'un de ces mots apparaît dans la spec. */
  keywords: z.array(z.string().min(1)).min(1),
});
export type ExpectedFeature = z.infer<typeof expectedFeatureSchema>;

/** Idée de référence (un fichier JSON par idée dans `datasets/ideas`). */
export const ideaCaseSchema = z.object({
  id: z.string().min(1),
  idea: z.string().min(1),
  expectedFeatures: z.array(expectedFeatureSchema).min(1),
  recordings: z.array(recordingSchema).min(1),
});
export type IdeaCase = z.infer<typeof ideaCaseSchema>;

const mergeCandidateSchema: z.ZodType<MergeCandidate> = z.object({
  ticketRisk: z.enum(["low", "medium", "high"]),
  checks: z.enum(["pending", "success", "failure", "none"]),
  baseBranchProtected: z.boolean(),
  changedFiles: z.array(z.string()),
  changedLines: z.number().int().nonnegative(),
});

/** Cas du moteur de règles (fichiers JSON de tableaux dans `datasets/merge-decisions`). */
export const mergeCaseSchema = z.object({
  name: z.string().min(1),
  /** Politique partielle : les valeurs par défaut de `ProjectPolicy` s'appliquent. */
  policy: z.unknown(),
  projectStatus: z.enum(["active", "paused"]),
  consumedMicroUsd: z.number().int().nonnegative(),
  pullRequest: mergeCandidateSchema,
  expected: z.object({
    decision: z.enum(["auto_merge", "needs_human"]),
    blockers: z.array(z.string()).optional(),
  }),
});
export type MergeCase = z.infer<typeof mergeCaseSchema>;

export type Datasets = { ideas: IdeaCase[]; mergeCases: MergeCase[] };

const readJsonFiles = (directory: string): unknown[] =>
  readdirSync(directory)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => JSON.parse(readFileSync(join(directory, file), "utf8")) as unknown);

/**
 * Charge les jeux de données d'un dossier (`ideas/` et `merge-decisions/`).
 * Ajouter un cas = ajouter un fichier JSON, sans code. Un fichier invalide fait échouer le chargement.
 */
export const loadDatasets = (root: string): Datasets => ({
  ideas: readJsonFiles(join(root, "ideas")).map((data) => ideaCaseSchema.parse(data)),
  mergeCases: readJsonFiles(join(root, "merge-decisions")).flatMap((data) =>
    z.array(mergeCaseSchema).parse(data),
  ),
});
