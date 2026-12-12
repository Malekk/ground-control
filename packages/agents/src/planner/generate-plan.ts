import {
  type LLMProvider,
  type LLMUsage,
  type PlanError,
  type SpecContent,
  ticketPlanSchema,
  type ValidatedPlan,
  validatePlan,
} from "@ground-control/core";
import { type AgentError, ensureToolCapableModel, llmError } from "../errors.js";
import { buildPlannerMessages, PLANNER_SYSTEM_PROMPT } from "./prompt.js";

/** Tentatives au total : la première, puis une relance avec les erreurs. */
export const MAX_PLAN_ATTEMPTS = 2;

export type GeneratePlanError =
  | AgentError
  | { code: "invalid_plan"; message: string; cause: PlanError | undefined };

export type GeneratedPlan = {
  /** Plan validé, à soumettre à la revue humaine : rien n'est encore créé chez le fournisseur. */
  plan: ValidatedPlan;
  /** Consommation de chaque appel, pour l'événement `llm.call`. */
  usages: LLMUsage[];
};

export type GeneratePlanResult =
  | { ok: true; value: GeneratedPlan }
  | { ok: false; error: GeneratePlanError; usages: LLMUsage[] };

/**
 * Demande un plan au modèle pour une spec validée, puis le valide (schéma, dépendances,
 * cycles). Un plan refusé est renvoyé une fois au modèle avec ses erreurs.
 */
export const generatePlan = async (
  llm: LLMProvider,
  spec: SpecContent,
): Promise<GeneratePlanResult> => {
  const usages: LLMUsage[] = [];
  const lacksTools = ensureToolCapableModel(llm.model);
  if (lacksTools) return { ok: false, error: lacksTools, usages };

  let feedback: string | undefined;
  let lastPlanError: PlanError | undefined;
  for (let attempt = 1; attempt <= MAX_PLAN_ATTEMPTS; attempt += 1) {
    const response = await llm.generateObject({
      system: PLANNER_SYSTEM_PROMPT,
      messages: buildPlannerMessages(spec, feedback),
      schema: ticketPlanSchema,
      schemaName: "ticket_plan",
    });
    if (!response.ok) {
      if (response.error.code !== "invalid_response") {
        return { ok: false, error: llmError(response.error), usages };
      }
      feedback = `la sortie ne respecte pas le schéma (${response.error.message})`;
      lastPlanError = undefined;
      continue;
    }
    usages.push(response.value.usage);
    const validated = validatePlan(response.value.object);
    if (validated.ok) return { ok: true, value: { plan: validated.value, usages } };
    lastPlanError = validated.error;
    feedback = validated.error.message;
  }
  return {
    ok: false,
    error: {
      code: "invalid_plan",
      message: `plan refusé après ${MAX_PLAN_ATTEMPTS} tentatives : ${feedback ?? "raison inconnue"}`,
      cause: lastPlanError,
    },
    usages,
  };
};
