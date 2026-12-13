import type { MicroUsd } from "../domain/common";
import type { Actor } from "../domain/event";
import type { ProjectPolicy } from "../domain/policy";
import type { ProviderError } from "../domain/provider-error";
import type { SecretValue } from "../domain/secret-value";
import type { EventLog } from "../ports/event-log";
import type {
  GenerateObjectRequest,
  GenerateObjectResponse,
  GenerateTextRequest,
  GenerateTextResponse,
  LLMModel,
  LLMProvider,
  LLMProviderName,
  LLMTextStream,
  LLMUsage,
} from "../ports/llm-provider";
import type { SecretRef, SecretStore } from "../ports/secret-store";
import { err, ok, type Result } from "../result";
import { checkBudget } from "../rules/budget";

/**
 * Appel d'un modèle pour un projet (#7, D-016, D-017) : contrôles avant l'appel (projet actif,
 * modèle connu et capable, budget, clé présente), puis journal `llm.call` sans prompt.
 * La clé n'est lue qu'au dernier moment et n'est jamais journalisée.
 */

export type LLMCallErrorCode =
  | "project_paused"
  | "unknown_model"
  | "model_lacks_tools"
  | "budget_exceeded"
  | "missing_llm_key"
  | "invalid_llm_key"
  | "llm_failed";

export type LLMCallError = {
  code: LLMCallErrorCode;
  message: string;
  /** Code d'origine quand l'échec vient du fournisseur (`llm_failed`). */
  providerCode?: ProviderError["code"];
};

/** Construit un `LLMProvider` à partir du catalogue (adaptateur, dans `connectors`). */
export interface LLMProviderFactory {
  /** Modèle du catalogue, ou `null` s'il est inconnu. Ne demande aucune clé. */
  describe(provider: LLMProviderName, modelId: string): LLMModel | null;
  create(model: LLMModel, apiKey: SecretValue): LLMProvider;
}

export type ProjectLLMContext = {
  projectId: string;
  status: "active" | "paused";
  llmProvider: LLMProviderName;
  llmModel: string;
  /** Référence du secret de la connexion du fournisseur, `null` sans connexion. */
  llmSecretRef: SecretRef | null;
  policy: Pick<ProjectPolicy, "monthlyBudgetUsd">;
  consumedMicroUsd: MicroUsd;
  actor: Actor;
  runId?: string | null;
};

export type LLMTask = {
  /** Usage de l'appel, journalisé (ex. `spec.chat`, `planner`). */
  purpose: string;
  /** Le chat et le planificateur exigent l'appel d'outils (D-016). */
  requiresTools: boolean;
};

export type ProjectLLMDeps = {
  factory: LLMProviderFactory;
  secrets: SecretStore;
  events: EventLog;
  now?: () => number;
};

const failure = (code: LLMCallErrorCode, message: string): LLMCallError => ({ code, message });

type Prepared = { provider: LLMProvider; model: LLMModel };

/** Contrôles et lecture de la clé ; le modèle est construit avec la clé du projet. */
export async function prepareProjectLLM(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
): Promise<Result<Prepared, LLMCallError>> {
  if (context.status === "paused") {
    return err(failure("project_paused", "projet en pause : aucun appel IA"));
  }
  const model = deps.factory.describe(context.llmProvider, context.llmModel);
  if (!model) {
    return err(failure("unknown_model", `modèle ${context.llmModel} absent du catalogue`));
  }
  if (task.requiresTools && !model.capabilities.toolCalls) {
    return err(
      failure("model_lacks_tools", `le modèle ${model.modelId} ne sait pas appeler d'outils`),
    );
  }
  const budget = checkBudget(context.policy, context.consumedMicroUsd, 0);
  if (!budget.ok) return err(failure("budget_exceeded", budget.error.message));

  const missingKey = failure("missing_llm_key", `aucune clé ${context.llmProvider} pour ce projet`);
  if (!context.llmSecretRef) return err(missingKey);
  const secret = await deps.secrets.get(context.llmSecretRef);
  if (!secret.ok) {
    return err(
      secret.error.code === "not_found"
        ? missingKey
        : {
            ...failure("llm_failed", "coffre de secrets indisponible"),
            providerCode: secret.error.code,
          },
    );
  }
  return ok({ provider: deps.factory.create(model, secret.value), model });
}

async function recordFailure(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  error: ProviderError,
): Promise<LLMCallError> {
  if (error.code !== "unauthorized") {
    return { ...failure("llm_failed", error.message), providerCode: error.code };
  }
  await deps.events.append({
    projectId: context.projectId,
    runId: context.runId ?? null,
    actorType: "system",
    actorId: null,
    type: "connection.invalid",
    payload: { provider: context.llmProvider, reason: "clé refusée par le fournisseur (401)" },
  });
  return failure("invalid_llm_key", `clé ${context.llmProvider} refusée par le fournisseur`);
}

/** Journalise l'appel : fournisseur, modèle, jetons, coût, durée ; jamais le prompt. */
export async function recordLLMCall(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
  model: LLMModel,
  usage: LLMUsage,
  durationMs: number,
): Promise<void> {
  await deps.events.append({
    projectId: context.projectId,
    runId: context.runId ?? null,
    actorType: context.actor.actorType,
    actorId: context.actor.actorId,
    type: "llm.call",
    payload: {
      provider: model.provider,
      model: model.modelId,
      purpose: task.purpose,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costMicroUsd: usage.costMicroUsd,
      durationMs: Math.max(0, Math.round(durationMs)),
    },
  });
}

async function run<T extends { usage: LLMUsage }>(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
  call: (provider: LLMProvider) => Promise<Result<T, ProviderError>>,
): Promise<Result<T, LLMCallError>> {
  const prepared = await prepareProjectLLM(deps, context, task);
  if (!prepared.ok) return prepared;
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const result = await call(prepared.value.provider);
  if (!result.ok) return err(await recordFailure(deps, context, result.error));
  await recordLLMCall(
    deps,
    context,
    task,
    prepared.value.model,
    result.value.usage,
    now() - startedAt,
  );
  return result;
}

export function projectGenerateText(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
  request: GenerateTextRequest,
): Promise<Result<GenerateTextResponse, LLMCallError>> {
  return run(deps, context, task, (provider) => provider.generateText(request));
}

export function projectGenerateObject<T>(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
  request: GenerateObjectRequest<T>,
): Promise<Result<GenerateObjectResponse<T>, LLMCallError>> {
  return run(deps, context, task, (provider) => provider.generateObject(request));
}

/**
 * Streaming pour un projet (écran de chat) : mêmes contrôles qu'un appel classique ;
 * `llm.call` est journalisé quand le flux se termine, avec les jetons et le coût réels.
 */
export async function projectStreamText(
  deps: ProjectLLMDeps,
  context: ProjectLLMContext,
  task: LLMTask,
  request: GenerateTextRequest,
): Promise<Result<LLMTextStream, LLMCallError>> {
  const prepared = await prepareProjectLLM(deps, context, task);
  if (!prepared.ok) return prepared;
  const { provider, model } = prepared.value;
  if (!provider.streamText) {
    return err(failure("llm_failed", `streaming indisponible pour ${model.modelId}`));
  }
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const stream = provider.streamText(request);
  if (!stream.ok) return err(await recordFailure(deps, context, stream.error));
  const result = stream.value.result.then(async (outcome) => {
    if (outcome.ok) {
      await recordLLMCall(deps, context, task, model, outcome.value.usage, now() - startedAt);
    } else {
      await recordFailure(deps, context, outcome.error);
    }
    return outcome;
  });
  return ok({ textStream: stream.value.textStream, result });
}
