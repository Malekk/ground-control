import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createOpenAI } from "@ai-sdk/openai";
import type {
  LLMModel,
  LLMProviderFactory,
  LLMProviderName,
  SecretValue,
} from "@ground-control/core";
import type { LanguageModel } from "ai";
import { AiSdkLLMProvider } from "./ai-sdk-provider";
import { findCatalogEntry, toLLMModel } from "./catalog";

/** Construit le modèle AI SDK d'un fournisseur ; la clé n'est révélée qu'ici, côté serveur. */
export type LanguageModelBuilder = (
  provider: LLMProviderName,
  modelId: string,
  apiKey: SecretValue,
) => LanguageModel;

export const buildLanguageModel: LanguageModelBuilder = (provider, modelId, apiKey) => {
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey: apiKey.reveal() })(modelId);
    case "openai":
      return createOpenAI({ apiKey: apiKey.reveal() })(modelId);
    case "deepseek":
      return createDeepSeek({ apiKey: apiKey.reveal() })(modelId);
  }
};

/**
 * Fabrique du port `LLMProviderFactory` (cœur) à partir du catalogue.
 * `build` est injectable : les tests passent un `MockLanguageModelV4`, jamais une vraie API.
 */
export type AiSdkProviderFactory = {
  describe: LLMProviderFactory["describe"];
  /** Renvoie l'adaptateur concret, qui expose aussi `streamText` (chat, #8). */
  create(model: LLMModel, apiKey: SecretValue): AiSdkLLMProvider;
};

export function createLLMProviderFactory(
  build: LanguageModelBuilder = buildLanguageModel,
): AiSdkProviderFactory {
  return {
    describe(provider, modelId) {
      const entry = findCatalogEntry(provider, modelId);
      return entry ? toLLMModel(entry) : null;
    },
    create(model, apiKey) {
      const entry = findCatalogEntry(model.provider, model.modelId);
      if (!entry) throw new Error(`modèle ${model.modelId} absent du catalogue`);
      return new AiSdkLLMProvider(build(model.provider, model.modelId, apiKey), entry);
    },
  };
}
