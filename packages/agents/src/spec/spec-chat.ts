import {
  type Actor,
  type LLMProvider,
  type LLMToolDefinition,
  type LLMUsage,
  type Spec,
  type SpecDependencies,
  type SpecError,
  specContentSchema,
  updateSpec,
} from "@ground-control/core";
import { type AgentError, ensureToolCapableModel, llmError } from "../errors.js";
import { buildSpecMessages, SPEC_SYSTEM_PROMPT, UPDATE_SPEC_TOOL_NAME } from "./prompt.js";

/** Outil proposé au modèle pour mettre à jour la spec ; l'entrée est validée par le domaine. */
export const updateSpecTool: LLMToolDefinition = {
  name: UPDATE_SPEC_TOOL_NAME,
  description:
    "Enregistre la spec complète mise à jour. Chaque appel crée une nouvelle version brouillon.",
  inputSchema: specContentSchema,
};

export type SpecChatInput = {
  projectId: string;
  userMessage: string;
  /** Agent à l'origine des versions créées (journal). */
  actor?: Actor;
};

export type SpecChatTurn = {
  reply: string;
  /** Versions créées pendant l'échange (une par appel valide de `updateSpec`). */
  createdVersions: Spec[];
  /** Appels de `updateSpec` refusés par le domaine (`spec_invalid`, `spec_locked`…). */
  rejectedUpdates: SpecError[];
  usage: LLMUsage;
};

export type SpecChatError = AgentError | { code: "storage_error"; message: string };

const DEFAULT_ACTOR: Actor = { actorType: "agent", actorId: "spec-chat" };

/**
 * Un échange du chat de spec (D-008) : la dernière version est réinjectée, le modèle répond
 * et appelle éventuellement `updateSpec` ; chaque appel valide crée une version brouillon N+1.
 */
export const runSpecChatTurn = async (
  llm: LLMProvider,
  deps: SpecDependencies,
  input: SpecChatInput,
): Promise<{ ok: true; value: SpecChatTurn } | { ok: false; error: SpecChatError }> => {
  const lacksTools = ensureToolCapableModel(llm.model);
  if (lacksTools) return { ok: false, error: lacksTools };
  const latest = await deps.specs.findLatest(input.projectId);
  if (!latest.ok) {
    return { ok: false, error: { code: "storage_error", message: latest.error.message } };
  }

  const response = await llm.generateText({
    system: SPEC_SYSTEM_PROMPT,
    messages: buildSpecMessages(latest.value, input.userMessage),
    tools: [updateSpecTool],
  });
  if (!response.ok) return { ok: false, error: llmError(response.error) };

  const createdVersions: Spec[] = [];
  const rejectedUpdates: SpecError[] = [];
  for (const call of response.value.toolCalls) {
    if (call.toolName !== UPDATE_SPEC_TOOL_NAME) continue;
    const result = await updateSpec(deps, {
      projectId: input.projectId,
      content: call.input,
      actor: input.actor ?? DEFAULT_ACTOR,
    });
    if (result.ok) createdVersions.push(result.value);
    else rejectedUpdates.push(result.error);
  }
  return {
    ok: true,
    value: {
      reply: response.value.text,
      createdVersions,
      rejectedUpdates,
      usage: response.value.usage,
    },
  };
};
