import { type ProviderError, providerError } from "../domain/provider-error.js";
import type {
  GenerateObjectRequest,
  GenerateObjectResponse,
  GenerateTextRequest,
  GenerateTextResponse,
  LLMModel,
  LLMProvider,
  LLMToolCall,
  LLMUsage,
} from "../ports/llm-provider.js";
import { err, ok, type Result } from "../result.js";

/** Réponse scriptée renvoyée par le faux modèle, dans l'ordre de la file. */
export type FakeLLMResponse =
  | { kind: "text"; text: string; toolCalls?: LLMToolCall[]; usage?: LLMUsage }
  | { kind: "object"; object: unknown; usage?: LLMUsage }
  | { kind: "error"; error: ProviderError };

export type FakeLLMCall =
  | { method: "generateText"; request: GenerateTextRequest }
  | { method: "generateObject"; request: GenerateObjectRequest<unknown> };

export const DEFAULT_FAKE_MODEL: LLMModel = {
  provider: "anthropic",
  modelId: "fake-model",
  capabilities: { toolCalls: true, structuredOutput: true },
};

const ZERO_USAGE: LLMUsage = { inputTokens: 0, outputTokens: 0, costMicroUsd: 0 };

/**
 * Faux modèle : renvoie des réponses scriptées et enregistre chaque appel.
 * Comme un vrai adaptateur, il valide la sortie structurée contre le schéma demandé.
 */
export class FakeLLMProvider implements LLMProvider {
  private readonly queue: FakeLLMResponse[];
  readonly calls: FakeLLMCall[] = [];

  constructor(
    responses: FakeLLMResponse[] = [],
    readonly model: LLMModel = DEFAULT_FAKE_MODEL,
  ) {
    this.queue = [...responses];
  }

  /** Ajoute des réponses à la fin de la file. */
  enqueue(...responses: FakeLLMResponse[]): void {
    this.queue.push(...responses);
  }

  get remainingResponses(): number {
    return this.queue.length;
  }

  async generateText(
    request: GenerateTextRequest,
  ): Promise<Result<GenerateTextResponse, ProviderError>> {
    this.calls.push({ method: "generateText", request });
    if (request.tools?.length && !this.model.capabilities.toolCalls) {
      return err(unsupported(this.model, "l'appel d'outils"));
    }
    const response = this.next();
    if (!response.ok) return response;
    const scripted = response.value;
    if (scripted.kind === "error") return err(scripted.error);
    if (scripted.kind !== "text") return err(mismatch("text", scripted.kind));
    return ok({
      text: scripted.text,
      toolCalls: scripted.toolCalls ?? [],
      usage: scripted.usage ?? ZERO_USAGE,
    });
  }

  async generateObject<T>(
    request: GenerateObjectRequest<T>,
  ): Promise<Result<GenerateObjectResponse<T>, ProviderError>> {
    this.calls.push({ method: "generateObject", request });
    if (!this.model.capabilities.structuredOutput) {
      return err(unsupported(this.model, "la sortie structurée"));
    }
    const response = this.next();
    if (!response.ok) return response;
    const scripted = response.value;
    if (scripted.kind === "error") return err(scripted.error);
    if (scripted.kind !== "object") return err(mismatch("object", scripted.kind));
    const parsed = request.schema.safeParse(scripted.object);
    if (!parsed.success) {
      return err(providerError("invalid_response", parsed.error.message));
    }
    return ok({ object: parsed.data, usage: scripted.usage ?? ZERO_USAGE });
  }

  private next(): Result<FakeLLMResponse, ProviderError> {
    const response = this.queue.shift();
    return response
      ? ok(response)
      : err(providerError("unavailable", "FakeLLMProvider : plus aucune réponse scriptée"));
  }
}

const unsupported = (model: LLMModel, feature: string): ProviderError =>
  providerError("unsupported", `le modèle ${model.modelId} ne gère pas ${feature}`);

const mismatch = (expected: string, actual: string): ProviderError =>
  providerError(
    "invalid_response",
    `FakeLLMProvider : réponse « ${actual} » reçue, « ${expected} » attendue`,
  );
