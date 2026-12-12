import type { LLMMessage, Spec } from "@ground-control/core";

export const UPDATE_SPEC_TOOL_NAME = "updateSpec";

/** Consignes du chat de spec (D-007, D-008). */
export const SPEC_SYSTEM_PROMPT = `Tu es l'assistant produit de Ground Control. Tu aides l'utilisateur à transformer une idée
en spec structurée, en français.

- À chaque fois que la spec change, appelle l'outil « ${UPDATE_SPEC_TOOL_NAME} » avec la spec COMPLÈTE
  (pas un extrait) : titre, résumé (problème et public visé, 1 à 3 phrases), 1 à 7 objectifs mesurables,
  1 à 30 fonctionnalités (id « F1 », « F2 »…, priorité must, should ou could), contraintes, stack (nom et raison),
  hors périmètre et questions ouvertes.
- Mets dans « openQuestions » tout ce que tu ne peux pas décider sans l'utilisateur ; pose-lui ces questions
  dans ta réponse.
- Tu ne valides jamais la spec : seul l'utilisateur la valide, avec le bouton « Valider la spec ».
- Réponds brièvement : résume ce qui a changé et pose les questions restantes.`;

/**
 * Messages d'un échange : l'historique n'est pas persisté (D-008), la dernière version de la
 * spec est réinjectée comme contexte, suivie du message de l'utilisateur.
 */
export const buildSpecMessages = (latest: Spec | null, userMessage: string): LLMMessage[] => {
  const context = latest
    ? `Spec actuelle (version ${latest.version}, ${latest.status}) :\n${JSON.stringify(latest.content, null, 2)}`
    : "Aucune spec pour l'instant : pars de l'idée de l'utilisateur.";
  return [
    { role: "user", content: context },
    { role: "user", content: userMessage },
  ];
};
