import {
  err,
  type GenerateObjectRequest,
  type GenerateObjectResponse,
  type GenerateTextRequest,
  type GenerateTextResponse,
  type LLMModel,
  type LLMProvider,
  type LLMTextStream,
  type LLMToolDefinition,
  type LLMUsage,
  ok,
  type ProviderError,
  providerError,
  type Result,
} from "@ground-control/core";
import {
  APICallError,
  generateText,
  type LanguageModel,
  NoObjectGeneratedError,
  Output,
  streamText,
  type ToolSet,
  tool,
} from "ai";
import { type CatalogEntry, costMicroUsd } from "./catalog";

/** Outils transmis au modèle sans `execute` : l'appelant exécute lui-même les appels (port du cœur). */
function toToolSet(tools: LLMToolDefinition[] | undefined): ToolSet | undefined {
  if (!tools?.length) return undefined;
  return Object.fromEntries(
    tools.map((definition) => [
      definition.name,
      tool({ description: definition.description, inputSchema: definition.inputSchema }),
    ]),
  );
}

/** Prompt et outils de la requête, sans propriété `undefined` (exactOptionalPropertyTypes). */
function promptOf(request: GenerateTextRequest) {
  const tools = toToolSet(request.tools);
  return {
    ...(request.system ? { system: request.system } : {}),
    messages: request.messages,
    ...(tools ? { tools } : {}),
  };
}

/**
 * Erreur du fournisseur traduite en `ProviderError`, avec des messages fixes :
 * le message brut peut contenir des en-têtes ou un extrait de la requête.
 */
export function toProviderError(error: unknown): ProviderError {
  if (NoObjectGeneratedError.isInstance(error)) {
    return providerError("invalid_response", "sortie du modèle non conforme au schéma");
  }
  if (APICallError.isInstance(error)) {
    const status = error.statusCode ?? 0;
    if (status === 401) return providerError("unauthorized", "clé refusée par le fournisseur");
    if (status === 403) return providerError("forbidden", "accès refusé par le fournisseur");
    if (status === 429) return providerError("rate_limited", "limite de débit du fournisseur");
    if (status === 400 || status === 422) {
      return providerError("invalid_request", "requête refusée par le fournisseur");
    }
    return providerError("unavailable", "fournisseur indisponible");
  }
  return providerError("unavailable", "échec de l'appel au fournisseur");
}

/** Adaptateur AI SDK du port `LLMProvider`, pour un modèle du catalogue. */
export class AiSdkLLMProvider implements LLMProvider {
  readonly model: LLMModel;

  constructor(
    private readonly languageModel: LanguageModel,
    private readonly entry: CatalogEntry,
  ) {
    this.model = {
      provider: entry.provider,
      modelId: entry.modelId,
      capabilities: {
        toolCalls: entry.supportsTools,
        structuredOutput: entry.supportsStructuredOutput,
      },
    };
  }

  private usage(raw: { inputTokens?: number | undefined; outputTokens?: number | undefined }) {
    const tokens = { inputTokens: raw.inputTokens ?? 0, outputTokens: raw.outputTokens ?? 0 };
    return { ...tokens, costMicroUsd: costMicroUsd(this.entry, tokens) } satisfies LLMUsage;
  }

  private refuseTools(request: GenerateTextRequest): ProviderError | null {
    if (request.tools?.length && !this.model.capabilities.toolCalls) {
      return providerError(
        "unsupported",
        `le modèle ${this.model.modelId} ne sait pas appeler d'outils`,
      );
    }
    return null;
  }

  async generateText(
    request: GenerateTextRequest,
  ): Promise<Result<GenerateTextResponse, ProviderError>> {
    const refused = this.refuseTools(request);
    if (refused) return err(refused);
    try {
      const result = await generateText({
        model: this.languageModel,
        ...promptOf(request),
      });
      return ok({
        text: result.text,
        toolCalls: result.toolCalls.map((call) => ({ toolName: call.toolName, input: call.input })),
        usage: this.usage(result.totalUsage),
      });
    } catch (error) {
      return err(toProviderError(error));
    }
  }

  /**
   * Sortie structurée par la sortie JSON native du fournisseur (jamais d'appel d'outil forcé,
   * D-016), validée par le schéma Zod.
   */
  async generateObject<T>(
    request: GenerateObjectRequest<T>,
  ): Promise<Result<GenerateObjectResponse<T>, ProviderError>> {
    if (!this.model.capabilities.structuredOutput) {
      return err(
        providerError(
          "unsupported",
          `le modèle ${this.model.modelId} ne produit pas de sortie structurée`,
        ),
      );
    }
    try {
      const result = await generateText({
        model: this.languageModel,
        ...(request.system ? { system: request.system } : {}),
        messages: request.messages,
        output: Output.object({
          schema: request.schema,
          ...(request.schemaName ? { name: request.schemaName } : {}),
        }),
      });
      const parsed = request.schema.safeParse(result.output);
      if (!parsed.success) {
        return err(providerError("invalid_response", "sortie du modèle non conforme au schéma"));
      }
      return ok({ object: parsed.data, usage: this.usage(result.totalUsage) });
    } catch (error) {
      return err(toProviderError(error));
    }
  }

  /** Texte en streaming, pour l'écran de chat (#8). Le résultat final porte jetons et coût. */
  streamText(request: GenerateTextRequest): Result<LLMTextStream, ProviderError> {
    const refused = this.refuseTools(request);
    if (refused) return err(refused);
    let failure: unknown = null;
    const stream = streamText({
      model: this.languageModel,
      ...promptOf(request),
      onError: ({ error }) => {
        failure = error;
      },
    });
    const result = (async (): Promise<Result<GenerateTextResponse, ProviderError>> => {
      try {
        const [text, toolCalls, usage] = await Promise.all([
          stream.text,
          stream.toolCalls,
          stream.totalUsage,
        ]);
        if (failure) return err(toProviderError(failure));
        return ok({
          text,
          toolCalls: toolCalls.map((call) => ({ toolName: call.toolName, input: call.input })),
          usage: this.usage(usage),
        });
      } catch (error) {
        return err(toProviderError(failure ?? error));
      }
    })();
    return ok({ textStream: stream.textStream, result });
  }
}
