import { type LLMMessage, PLAN_LIMITS, type SpecContent } from "@ground-control/core";

/** Consignes du planificateur : règles de découpage de D-009 et niveaux de risque de D-010. */
export const PLANNER_SYSTEM_PROMPT = `Tu es le planificateur de Ground Control. Tu découpes une spec produit validée en tickets
qu'un agent de code exécutera un par un dans la CI du dépôt.

Règles de découpage :
- Un ticket = un objectif, une PR de taille raisonnable (moins de ${PLAN_LIMITS.targetChangedLines} lignes modifiées).
- Entre 1 et ${PLAN_LIMITS.maxTickets} tickets. Clés « T1 », « T2 »… dans l'ordre où tu les proposes.
- Titre de ${PLAN_LIMITS.maxTitleLength} caractères au plus, à l'infinitif, en français.
- De 1 à ${PLAN_LIMITS.maxAcceptanceCriteria} critères de fin, chacun vérifiable par un test ou une commande.
- « dependsOn » ne cite que des clés du plan ; aucune dépendance circulaire.
- « files » : au plus ${PLAN_LIMITS.maxFiles} chemins ou globs indicatifs, relatifs à la racine du dépôt.

Niveau de risque :
- « high » si le ticket touche la CI (.github/), une migration de base, un fichier .env, vercel.json ou CODEOWNERS,
  ou s'il touche à la sécurité, à l'authentification ou aux paiements ;
- « medium » si le ticket modifie un comportement existant ou plusieurs modules ;
- « low » sinon.

Couvre toutes les fonctionnalités « must » de la spec. Ne planifie rien de ce qui est hors périmètre.`;

/** Message utilisateur : la spec validée, puis les erreurs de la tentative précédente s'il y en a. */
export const buildPlannerMessages = (spec: SpecContent, feedback?: string): LLMMessage[] => {
  const messages: LLMMessage[] = [
    { role: "user", content: `Spec validée (JSON) :\n${JSON.stringify(spec, null, 2)}` },
  ];
  if (feedback) {
    messages.push({
      role: "user",
      content: `Ton plan précédent a été refusé : ${feedback}. Corrige-le et renvoie le plan complet.`,
    });
  }
  return messages;
};
