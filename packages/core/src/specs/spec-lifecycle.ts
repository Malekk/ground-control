import type { Actor } from "../domain/event.js";
import type { Spec } from "../domain/spec.js";
import type { EventLog } from "../ports/event-log.js";
import type { SpecRepository } from "../ports/spec-repository.js";
import { err, ok, type Result } from "../result.js";
import { type SpecError, storageError } from "./spec-errors.js";
import {
  ensureApprovable,
  ensureEditable,
  nextVersionNumber,
  parseSpecContent,
} from "./spec-rules.js";

export type SpecDependencies = { specs: SpecRepository; events: EventLog };

export type UpdateSpecInput = { projectId: string; content: unknown; actor: Actor };

/**
 * Enregistre une mise à jour de la spec (outil `updateSpec`, D-008) : chaque mise à jour
 * valide crée une nouvelle version brouillon N+1 ; la version N reste lisible.
 */
export const updateSpec = async (
  deps: SpecDependencies,
  input: UpdateSpecInput,
): Promise<Result<Spec, SpecError>> => {
  const content = parseSpecContent(input.content);
  if (!content.ok) return content;
  const latest = await deps.specs.findLatest(input.projectId);
  if (!latest.ok) return err(storageError(latest.error));
  const editable = ensureEditable(latest.value);
  if (!editable.ok) return editable;
  return createDraft(deps, {
    projectId: input.projectId,
    version: nextVersionNumber(latest.value),
    title: content.value.title,
    content: content.value,
    actor: input.actor,
  });
};

export type OpenRevisionInput = { projectId: string; actor: Actor };

/**
 * Rouvre une spec validée : crée un brouillon N+1 qui reprend son contenu. La version
 * validée reste active jusqu'à la validation du nouveau brouillon. Action humaine uniquement.
 */
export const openRevision = async (
  deps: SpecDependencies,
  input: OpenRevisionInput,
): Promise<Result<Spec, SpecError>> => {
  if (input.actor.actorType !== "human") return err(humanOnly("rouvrir"));
  const latest = await deps.specs.findLatest(input.projectId);
  if (!latest.ok) return err(storageError(latest.error));
  if (latest.value?.status !== "approved") {
    return err({ code: "spec_not_approved", message: "la dernière version n'est pas validée" });
  }
  return createDraft(deps, {
    projectId: input.projectId,
    version: latest.value.version + 1,
    title: latest.value.title,
    content: latest.value.content,
    actor: input.actor,
  });
};

export type ApproveSpecInput = { projectId: string; version: number; actor: Actor };

/**
 * Valide une version (bouton « Valider la spec ») : seul l'humain valide, sans question
 * ouverte. La version validée précédente est archivée (D-008).
 */
export const approveSpec = async (
  deps: SpecDependencies,
  input: ApproveSpecInput,
): Promise<Result<Spec, SpecError>> => {
  if (input.actor.actorType !== "human") return err(humanOnly("valider"));
  const target = await deps.specs.findByVersion(input.projectId, input.version);
  if (!target.ok) {
    return target.error.code === "not_found"
      ? err({ code: "spec_not_found", message: `version ${input.version} introuvable` })
      : err(storageError(target.error));
  }
  const approvable = ensureApprovable(target.value);
  if (!approvable.ok) return approvable;
  const previous = await deps.specs.findApproved(input.projectId);
  if (!previous.ok) return err(storageError(previous.error));

  const approved = await deps.specs.saveApproval({
    approveId: target.value.id,
    archiveId: previous.value?.id ?? null,
  });
  if (!approved.ok) return err(storageError(approved.error));
  const logged = await deps.events.append({
    ...input.actor,
    projectId: input.projectId,
    runId: null,
    type: "spec.approved",
    payload: { specId: approved.value.id, version: approved.value.version },
  });
  return logged.ok ? ok(approved.value) : err(storageError(logged.error));
};

type DraftInput = Pick<Spec, "projectId" | "version" | "title" | "content"> & { actor: Actor };

const createDraft = async (
  deps: SpecDependencies,
  { actor, ...draft }: DraftInput,
): Promise<Result<Spec, SpecError>> => {
  const inserted = await deps.specs.insertDraft(draft);
  if (!inserted.ok) return err(storageError(inserted.error));
  const logged = await deps.events.append({
    ...actor,
    projectId: draft.projectId,
    runId: null,
    type: "spec.version_created",
    payload: { specId: inserted.value.id, version: inserted.value.version },
  });
  return logged.ok ? ok(inserted.value) : err(storageError(logged.error));
};

const humanOnly = (action: string): SpecError => ({
  code: "approval_requires_human",
  message: `seul un humain peut ${action} une spec`,
});
