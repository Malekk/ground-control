// Adaptateurs qui implémentent les ports du cœur.
export const packageName = "connectors";
export { AiSdkLLMProvider, toProviderError } from "./llm/ai-sdk-provider";
export {
  type CatalogEntry,
  costMicroUsd,
  findCatalogEntry,
  MODEL_CATALOG,
  toLLMModel,
} from "./llm/catalog";
export {
  type AiSdkProviderFactory,
  buildLanguageModel,
  createLLMProviderFactory,
  type LanguageModelBuilder,
} from "./llm/factory";
export { connectMcpServer } from "./llm/mcp";
export * from "./upstash/index";
export { VaultSecretStore } from "./vault/vault-secret-store";
export * from "./vercel/index";
