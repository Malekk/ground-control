import { specContentSchema } from "@ground-control/core";
import type { ExpectedFeature } from "../datasets.js";
import { mean, normalizeText } from "./text.js";

export type SpecScores = { schema: number; coverage: number };

/**
 * Conformité au schéma D-007 (0 ou 1) et couverture des fonctionnalités attendues
 * (part des fonctionnalités attendues retrouvées dans les `features` de la spec).
 */
export const scoreSpec = (raw: unknown, expected: ExpectedFeature[]): SpecScores => {
  const parsed = specContentSchema.safeParse(raw);
  if (!parsed.success) return { schema: 0, coverage: 0 };
  const corpus = normalizeText(
    parsed.data.features.map((feature) => `${feature.title} ${feature.description}`).join(" \n "),
  );
  const covered = expected.map((feature) =>
    feature.keywords.some((keyword) => corpus.includes(normalizeText(keyword))) ? 1 : 0,
  );
  return { schema: 1, coverage: mean(covered) };
};
