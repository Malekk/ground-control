# ADR 0003 : Cœur hexagonal, ports et implémentations factices

- Statut : accepté
- Date : 2026-12-12
- Ticket : #6

## Contexte

Ground Control parle à plusieurs fournisseurs externes (GitHub, Vercel, Anthropic, OpenAI, DeepSeek) et doit pouvoir en
ajouter sans toucher au domaine. AGENTS.md impose une architecture hexagonale : `packages/core` ne dépend d'aucun SDK.

## Décision

- `packages/core` contient les **entités** (Project, Spec, Ticket, Run, Policy, Event) sous forme de schémas Zod, et les
  **ports** : `TicketProvider`, `GitProvider`, `LLMProvider`, `DeployProvider` (AGENTS.md), plus `SecretStore` et
  `EventLog` (D-032).
- `SecretStore` : `put` / `get` / `delete` par référence (`connections.vault_secret_id`), côté serveur uniquement. Le
  secret circule sous forme de `SecretValue`, masquée dans `toString`, `JSON.stringify` et `console.log`.
- `EventLog` : `append` et `list` uniquement, aucune méthode de modification (table `events` en ajout seul). Un
  événement est une union discriminée Zod sur `type` (liste fermée de D-019), avec `actorType` / `actorId`.
- Les montants sont des **micro-dollars entiers** (`costMicroUsd`, D-015), jamais des flottants.
- `SpecRepository` (#27) : lecture des versions, insertion d'un brouillon, validation atomique (la version validée
  précédente est archivée dans la même opération).
- `LockProvider` (verrou `SET NX` avec jeton, libéré seulement par son détenteur), `RateLimiter` (fenêtre fixe),
  `Scheduler` (appel différé et signé vers une route `/api/...`), `RunRepository` et `ProjectRepository` (méthodes
  ajoutées au besoin des tickets) arrivent avec #13. `RateLimiter` n'est pas listé dans D-032 : c'est un port de plus,
  pour garder la limitation de débit (D-025) testable sans Redis.
- Les ports restants de D-032 (`TicketRepository`, et les méthodes manquantes des dépôts) arrivent avec leur ticket,
  selon les mêmes règles.
- Les statuts des entités reprennent exactement les enums de la base (`packages/db`) pour que la conversion soit triviale ;
  `core` n'importe jamais `packages/db`.
- Chaque méthode de port renvoie un `Result<T, ProviderError>` (D-029) : les erreurs attendues sont des valeurs
  `{ code, message }` (`not_found`, `rate_limited`, `unsupported`…), jamais des exceptions.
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
