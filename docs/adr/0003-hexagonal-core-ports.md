# ADR 0003 : Cœur hexagonal, ports et implémentations factices

- Statut : accepté
- Date : 2026-12-12
- Ticket : #6

## Contexte

Ground Control parle à plusieurs fournisseurs externes (GitHub, Vercel, Anthropic, OpenAI, DeepSeek) et doit pouvoir en
ajouter sans toucher au domaine. AGENTS.md impose une architecture hexagonale : `packages/core` ne dépend d'aucun SDK.

## Décision

- `packages/core` contient les **entités** (Project, Spec, Ticket, Run, Policy, Event) sous forme de schémas Zod, et quatre
  **ports** : `TicketProvider`, `GitProvider`, `LLMProvider`, `DeployProvider`.
- Les statuts des entités reprennent exactement les enums de la base (`packages/db`) pour que la conversion soit triviale ;
  `core` n'importe jamais `packages/db`.
- Chaque méthode de port renvoie un `Result<T, ProviderError>` : les erreurs attendues (`not_found`, `rate_limited`,
  `unsupported`…) sont des valeurs typées, jamais des exceptions.
- Une instance de port est liée à un contexte (un dépôt, un modèle) : la configuration et les secrets restent dans
  l'adaptateur, côté serveur.
- `LLMProvider` expose les capacités du modèle (`toolCalls`, `structuredOutput`) ; une requête avec outils sur un modèle
  qui n'en gère pas échoue avec `unsupported`. Aucun type de l'AI SDK n'apparaît dans le port.
- Chaque port a un **fake** en mémoire, exporté par `@ground-control/core/testing`, testé contre le contrat du port.
  Le faux LLM rejoue une file de réponses scriptées, enregistre les appels et valide la sortie contre le schéma demandé.
- **Zod** est la seule dépendance de `core` : c'est une bibliothèque de validation imposée par la stack, pas un SDK de
  fournisseur. Elle permet de définir une seule fois les schémas et les types (`z.infer`).

## Conséquences

- Les adaptateurs (`packages/connectors`) implémentent les ports et convertissent les erreurs du SDK en `ProviderError`.
- Les agents, le planificateur et les évals se testent sans réseau grâce aux fakes.
- Un nouveau besoin (ex. streaming du chat) demandera d'étendre un port : à faire dans `core`, avec le fake correspondant.
