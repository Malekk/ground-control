import type { LLMProvider } from "@ground-control/core";
import { FakeLLMProvider } from "@ground-control/core/testing";
import { z } from "zod";
import type { IdeaCase, Recording } from "./datasets.js";

export type ReplayedOutputs = { spec: unknown; plan: unknown };

/** Fournisseur factice qui rejoue la spec puis le plan enregistrés : aucun appel réseau. */
export const replayProvider = (recording: Recording): LLMProvider =>
  new FakeLLMProvider(
    [
      { kind: "object", object: recording.spec },
      { kind: "object", object: recording.plan },
    ],
    {
      provider: recording.provider,
      modelId: recording.model,
      capabilities: { toolCalls: true, structuredOutput: true },
    },
  );

/**
 * Exécute la chaîne idée → spec → plan contre un fournisseur. Les sorties sont gardées
 * brutes (schéma `unknown`) : ce sont les scoreurs qui jugent leur conformité.
 * À remplacer par les vrais agents de `packages/agents` quand #8 et #9 seront livrés.
 */
export const runPipeline = async (
  llm: LLMProvider,
  idea: IdeaCase["idea"],
): Promise<ReplayedOutputs> => {
  const spec = await llm.generateObject({
    schema: z.unknown(),
    schemaName: "spec",
    messages: [{ role: "user", content: idea }],
  });
  const plan = await llm.generateObject({
    schema: z.unknown(),
    schemaName: "plan",
    messages: [{ role: "user", content: JSON.stringify(spec.ok ? spec.value.object : null) }],
  });
  return { spec: spec.ok ? spec.value.object : null, plan: plan.ok ? plan.value.object : null };
};
