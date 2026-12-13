import type { LLMModel, LLMProviderName } from "@ground-control/core";

/**
 * Catalogue des modèles : seule source des prix (D-016). Prix en micro-dollars US par million de
 * jetons, toujours entiers (D-015). Ajouter un modèle = une ligne ici et un test.
 *
 * Sources : tarifs Anthropic (API directe) ; tarifs OpenAI et DeepSeek publics à la date indiquée,
 * à revérifier avant la mise en production (voir la PR #7).
 */
export type CatalogEntry = {
  provider: LLMProviderName;
  modelId: string;
  inputMicroUsdPerMillion: number;
  outputMicroUsdPerMillion: number;
  supportsTools: boolean;
  supportsStructuredOutput: boolean;
};

const usdPerMillion = (usd: number): number => Math.round(usd * 1_000_000);

export const MODEL_CATALOG: readonly CatalogEntry[] = [
  // Anthropic (tarifs vérifiés le 2026-12-12).
  {
    provider: "anthropic",
    modelId: "claude-opus-5-5",
    inputMicroUsdPerMillion: usdPerMillion(4),
    outputMicroUsdPerMillion: usdPerMillion(20),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  {
    provider: "anthropic",
    modelId: "claude-sonnet-5-5",
    inputMicroUsdPerMillion: usdPerMillion(2),
    outputMicroUsdPerMillion: usdPerMillion(10),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  {
    provider: "anthropic",
    modelId: "claude-haiku-5-5",
    inputMicroUsdPerMillion: usdPerMillion(0.1),
    outputMicroUsdPerMillion: usdPerMillion(0.5),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  // OpenAI (à revérifier).
  {
    provider: "openai",
    modelId: "gpt-5",
    inputMicroUsdPerMillion: usdPerMillion(1.25),
    outputMicroUsdPerMillion: usdPerMillion(10),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  {
    provider: "openai",
    modelId: "gpt-5-mini",
    inputMicroUsdPerMillion: usdPerMillion(0.25),
    outputMicroUsdPerMillion: usdPerMillion(2),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  // DeepSeek (à revérifier). `deepseek-reasoner` (R1) ne sait pas appeler d'outils.
  {
    provider: "deepseek",
    modelId: "deepseek-chat",
    inputMicroUsdPerMillion: usdPerMillion(0.27),
    outputMicroUsdPerMillion: usdPerMillion(1.1),
    supportsTools: true,
    supportsStructuredOutput: true,
  },
  {
    provider: "deepseek",
    modelId: "deepseek-reasoner",
    inputMicroUsdPerMillion: usdPerMillion(0.55),
    outputMicroUsdPerMillion: usdPerMillion(2.19),
    supportsTools: false,
    supportsStructuredOutput: false,
  },
];

export function findCatalogEntry(provider: LLMProviderName, modelId: string): CatalogEntry | null {
  return (
    MODEL_CATALOG.find((entry) => entry.provider === provider && entry.modelId === modelId) ?? null
  );
}

export function toLLMModel(entry: CatalogEntry): LLMModel {
  return {
    provider: entry.provider,
    modelId: entry.modelId,
    capabilities: {
      toolCalls: entry.supportsTools,
      structuredOutput: entry.supportsStructuredOutput,
    },
  };
}

/**
 * Coût d'un appel en micro-dollars entiers, arrondi au micro-dollar supérieur.
 * Calcul en entiers (BigInt) : aucune erreur d'arrondi flottant.
 */
export function costMicroUsd(
  entry: Pick<CatalogEntry, "inputMicroUsdPerMillion" | "outputMicroUsdPerMillion">,
  usage: { inputTokens: number; outputTokens: number },
): number {
  const total =
    BigInt(usage.inputTokens) * BigInt(entry.inputMicroUsdPerMillion) +
    BigInt(usage.outputTokens) * BigInt(entry.outputMicroUsdPerMillion);
  const million = 1_000_000n;
  return Number((total + million - 1n) / million);
}
