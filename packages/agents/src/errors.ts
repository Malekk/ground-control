import type { LLMModel, ProviderError } from "@ground-control/core";

/** Erreurs communes aux agents, au format `{ code, message }` (D-029). */
export type AgentError =
  | { code: "model_lacks_tools"; message: string }
  | { code: "llm_error"; message: string; cause: ProviderError };

/** Les tâches du chat et du planificateur exigent un modèle qui sait appeler des outils (D-016). */
export const ensureToolCapableModel = (model: LLMModel): AgentError | undefined =>
  model.capabilities.toolCalls
    ? undefined
    : {
        code: "model_lacks_tools",
        message: `le modèle ${model.modelId} ne gère pas l'appel d'outils : choisissez-en un autre`,
      };

export const llmError = (cause: ProviderError): AgentError => ({
  code: "llm_error",
  message: `appel au modèle impossible : ${cause.message}`,
  cause,
});
