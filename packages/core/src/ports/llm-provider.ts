import { z } from "zod";
import type { ProviderError } from "../domain/provider-error";
import type { Result } from "../result";

export const llmProviderNameSchema = z.enum(["anthropic", "openai", "deepseek"]);
export type LLMProviderName = z.infer<typeof llmProviderNameSchema>;

export const llmCapabilitiesSchema = z.object({
  /** Le modèle sait appeler des outils (ex. faux pour DeepSeek R1). */
  toolCalls: z.boolean(),
  /** Le modèle sait produire une sortie structurée. */
  structuredOutput: z.boolean(),
});
export type LLMCapabilities = z.infer<typeof llmCapabilitiesSchema>;

export const llmModelSchema = z.object({
  provider: llmProviderNameSchema,
  modelId: z.string().min(1),
  capabilities: llmCapabilitiesSchema,
});
export type LLMModel = z.infer<typeof llmModelSchema>;

export const llmMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});
export type LLMMessage = z.infer<typeof llmMessageSchema>;

export const llmUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  /** Coût estimé de l'appel, en micro-dollars entiers (D-015). */
  costMicroUsd: z.number().int().nonnegative(),
});
export type LLMUsage = z.infer<typeof llmUsageSchema>;

/** Outil proposé au modèle. Son exécution reste à la charge de l'appelant. */
export type LLMToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
};

export const llmToolCallSchema = z.object({
  toolName: z.string().min(1),
  input: z.unknown(),
});
export type LLMToolCall = z.infer<typeof llmToolCallSchema>;

type LLMBaseRequest = {
  system?: string;
  messages: LLMMessage[];
};

export type GenerateTextRequest = LLMBaseRequest & {
  /** Exige `capabilities.toolCalls` ; sinon l'appel échoue avec `unsupported`. */
  tools?: LLMToolDefinition[];
};

export type GenerateTextResponse = {
  text: string;
  toolCalls: LLMToolCall[];
  usage: LLMUsage;
};

export type GenerateObjectRequest<T> = LLMBaseRequest & {
  schema: z.ZodType<T>;
  /** Nom court de l'objet attendu, transmis au modèle. */
  schemaName?: string;
};

export type GenerateObjectResponse<T> = {
  object: T;
  usage: LLMUsage;
};

/** Flux de texte d'un appel en streaming, suivi du résultat complet (jetons et coût). */
export type LLMTextStream = {
  textStream: AsyncIterable<string>;
  result: Promise<Result<GenerateTextResponse, ProviderError>>;
};

/**
 * Port vers un modèle de langage. Une instance est liée à un fournisseur et un modèle.
 * Une sortie qui ne respecte pas le schéma donne une erreur `invalid_response`.
 */
export interface LLMProvider {
  readonly model: LLMModel;
  generateText(request: GenerateTextRequest): Promise<Result<GenerateTextResponse, ProviderError>>;
  generateObject<T>(
    request: GenerateObjectRequest<T>,
  ): Promise<Result<GenerateObjectResponse<T>, ProviderError>>;
  /** Streaming du texte (écran de chat). Facultatif : un adaptateur peut ne pas le proposer. */
  streamText?(request: GenerateTextRequest): Result<LLMTextStream, ProviderError>;
}
