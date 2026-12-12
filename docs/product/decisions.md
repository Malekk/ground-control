# Décisions produit V1

Ce document fixe le cadre produit de la V1 et tranche à l'avance les questions que les tickets #3 à #17 vont poser.
Il complète `AGENTS.md` (règles de travail) et `docs/adr/` (décisions d'architecture). En cas de conflit,
`AGENTS.md` prime ; une décision ci-dessous ne peut être changée que par une nouvelle décision du registre.

Source : [document d'analyse](https://claude.ai/artifact/TcxEriRsLQn3i22TvgTRGc), issues #1 à #17.

## Vision V1

1. Je décris un produit dans un chat ; Ground Control en tire une spec structurée que je valide.
2. Le planificateur découpe la spec en tickets courts, avec dépendances et niveau de risque ; je valide le plan.
3. Les tickets sont créés dans le dépôt GitHub du produit ; un agent (Claude Code) les exécute dans la CI du dépôt.
4. Les PR sont mergées automatiquement seulement si mes règles le permettent ; sinon elles attendent ma validation.
5. Je vois tout dans un journal en temps réel (coûts compris) et je peux tout arrêter en un clic.

## Périmètre

| V1                                                         | Hors V1                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| Un propriétaire par projet, plusieurs projets par compte   | Équipes, invitations, rôles partagés                          |
| Connexion GitHub (Supabase Auth)                           | Autres fournisseurs d'identité                                |
| GitHub pour tickets et Git, token fine-grained par projet  | Jira, Trello, GitLab, GitHub App                              |
| Claude Code (`claude-code-action`) comme agent d'exécution | OpenCode, agents multiples au choix                           |
| IA : Anthropic, OpenAI, DeepSeek, clé de l'utilisateur     | Gemini, clé fournie par Ground Control, modèles locaux        |
| Vercel pour le suivi des déploiements                      | Laravel Cloud, autres hébergeurs                              |
| Journal, tableau de bord, coût du mois, bouton d'arrêt     | Mesure de l'effet en production (V2), Langfuse                |
| Notifications dans l'interface                             | E-mail, Slack, notifications push                             |
| Interface en français                                      | Internationalisation                                          |
| Évals sur jeux de référence enregistrés                    | Évals en ligne sur le trafic réel                             |
|                                                            | Brique AWS (Lambda + SQS), suppression ou archivage de projet |

## Priorités et ordre de livraison

Ordre imposé par les dépendances des tickets. Deux voies en parallèle, branches empilées quand la dépendance
n'est pas mergée (D-001).

| Étape | Voie A (cœur)                                  | Voie B (infra)                   | Jalon utilisable               |
| ----- | ---------------------------------------------- | -------------------------------- | ------------------------------ |
| 1     | #6 ports + fakes                               | #3 schéma, #4, schéma V1 (D-004) | Je me connecte                 |
| 2     | #9 logique pure (schéma ticket, ordre, cycles) | #5 coffre de secrets             | J'enregistre mes clés          |
| 3     | #16 évals sur fixtures                         | #7 couche IA                     | —                              |
| 4     | #8 chat → spec                                 | #10 connecteur GitHub            | Idée → spec → tickets GitHub   |
| 5     | #11 workflow agent                             | #13 Upstash                      | Ticket `ready` → PR            |
| 6     | #12 merge auto                                 | #14 Vercel                       | PR → merge → déploiement suivi |
| 7     | #15 journal temps réel                         | #17 garde-fous                   | **V1 complète**                |

Priorité en cas de manque de temps : #17 (garde-fous) ne se coupe pas ; #14 et #16 (comparatif fournisseurs)
peuvent glisser après le premier ticket livré de bout en bout.

## Registre des décisions

Format : contexte, décision, conséquence. Les identifiants ne sont jamais réutilisés.

### D-001 — Workflow Git et branches empilées

- **Contexte** : plusieurs devs travaillent en parallèle sur des tickets dépendants ; seul l'humain merge.
- **Décision** : toute branche part de `dev`, toute PR cible `dev`. Si la dépendance n'est pas mergée, la branche
  part de la branche de la dépendance et sa PR cible cette branche (branche empilée) ; elle est rebasée sur `dev`
  après le merge de la dépendance. Les PR vers `dev` sont **fusionnées automatiquement quand la CI est verte**
  (ruleset « Protection dev », méthode merge uniquement) : c'est l'orchestrateur ou l'humain qui active ce
  merge automatique ; un agent n'en lance jamais lui-même (« Ne jamais merger soi-même », `AGENTS.md`). Seul l'humain fusionne `dev` dans `main`.
- **Conséquence** : la description de chaque PR empilée indique « Empilée sur #N ». Cette règle concerne le dépôt
  Ground Control lui-même ; le merge automatique des PR des dépôts produits est un sujet distinct (D-011, #12).

### D-002 — Modèle multi-projet et rôles

- **Contexte** : le schéma (#3) porte `projects.owner_id` et des règles RLS « propriétaire seulement ».
- **Décision** : un compte peut avoir plusieurs projets ; chaque projet a **un seul propriétaire**, qui a tous les
  droits. Pas de membres, d'invitations ni de rôles en V1.
- **Conséquence** : toutes les règles RLS se résument à « le projet m'appartient ». Le partage est une évolution V2
  (table `project_members`), sans impact sur le cœur.

### D-003 — Un projet = un dépôt GitHub

- **Contexte** : il faut savoir où créer les tickets et où tourne l'agent.
- **Décision** : un projet est lié à un seul dépôt (`owner/nom`) et à sa branche principale (`main` par défaut,
  modifiable). Le dépôt est saisi à la création du projet ou à l'ajout de la connexion GitHub.
- **Conséquence** : la colonne `projects.default_branch` est ajoutée par le ticket de schéma (D-004).

### D-004 — Évolution du schéma

- **Contexte** : le schéma de #3 (PR #20) ne contient pas toutes les colonnes citées dans l'analyse (statut du
  projet, version de spec, risque des tickets, coût des runs…).
- **Décision** (révisée à la demande du PO) : un **ticket unique « Compléter le schéma V1 »**, porté par la voie B
  juste après #3 et avant #5 (#4 n'en dépend pas), ajoute en **une seule nouvelle migration** : `projects.status` (`active | paused`),
  `projects.default_branch`, `projects.llm_provider`, `projects.llm_model` (D-016) ; `specs.version` (unique par
  projet) ; `tickets.risk`, `tickets.acceptance_criteria`, `tickets.depends_on`, `tickets.files`,
  `tickets.position`, `tickets.plan_key` ; `runs.model`, `runs.attempt`, `runs.input_tokens`, `runs.output_tokens`,
  `runs.cost_micro_usd`, `runs.pull_request_url` ; `events.actor_type`, `events.actor_id` (D-019). La publication
  Realtime reste dans #15. Ensuite, les migrations sont **sérialisées** : une seule branche à la fois touche
  `packages/db/migrations` ; un ticket qui en a besoin l'annonce et attend que la précédente soit fusionnée.
  Une migration mergée n'est jamais modifiée.
- **Conséquence** : pas de conflit de journal Drizzle entre branches parallèles ; les tickets #5 à #17 trouvent le
  schéma complet.

### D-005 — Accès à la base et RLS côté serveur

- **Contexte** : Drizzle se connecte avec `DATABASE_URL`, rôle qui contourne la RLS.
- **Décision** : toute requête faite pour un utilisateur passe par un helper unique `withUserContext(userId, fn)`
  (dans `packages/db`) qui ouvre une transaction, fait `set local role authenticated` et pose
  `request.jwt.claims` : la RLS s'applique réellement. L'accès sans RLS est réservé au code système (webhooks,
  tâches QStash), regroupé dans un module `system` explicitement nommé.
- **Conséquence** : un oubli de filtre `owner_id` ne fuit pas de données. Le client Supabase JS ne sert qu'à
  l'auth et au Realtime.

### D-006 — Connexions et secrets

- **Contexte** : #5 stocke tokens et clés dans Vault ; le schéma impose une connexion par fournisseur et par projet.
- **Décision** : les connexions sont **par projet** (une clé utilisée par deux projets est saisie deux fois).
  Le secret est écrit et lu via des fonctions SQL `SECURITY DEFINER` exécutables par `service_role` uniquement,
  appelées par l'adaptateur Vault du port `SecretStore` (D-032), côté serveur uniquement. Après saisie,
  l'interface n'affiche que le libellé et les 4 derniers caractères, jamais le secret.
- **Conséquence** : supprimer une connexion supprime le secret dans la même transaction.

### D-007 — Contenu d'une spec structurée

- **Contexte** : #8 demande un schéma Zod de spec ; #9 et #16 en dépendent.
- **Décision** : schéma `Spec` dans `packages/core` :
  - `title` (texte court) et `summary` (problème et public visé, 1 à 3 phrases) ;
  - `goals` : 1 à 7 objectifs mesurables (texte) ;
  - `features` : 1 à 30 éléments `{ id, title, description, priority: "must" | "should" | "could" }` ;
  - `constraints` : liste de textes (techniques, légales, budget) ;
  - `stack` : liste `{ name, reason }` (peut être vide) ;
  - `outOfScope` : liste de textes ;
  - `openQuestions` : liste de textes (doit être vide pour valider la spec).
- **Conséquence** : `openQuestions` non vide bloque le bouton de validation. Les évals (#16) vérifient la couverture
  des `features` attendues.

### D-008 — Comment le chat produit et termine une spec

- **Contexte** : #8 demande des itérations jusqu'à validation et une spec versionnée et verrouillée.
- **Décision** :
  - L'IA met à jour la spec via un outil `updateSpec` (sortie validée par Zod). Chaque appel valide crée une
    **nouvelle version brouillon** (nouvelle ligne `specs`, `version` incrémentée).
  - **Seul l'humain valide**, avec le bouton « Valider la spec » ; l'IA ne peut jamais valider. La version validée
    passe en `approved` et n'est plus modifiable (contrôle dans le domaine et trigger en base).
  - Une seule spec validée active par projet : valider une nouvelle version archive la précédente.
  - L'historique des messages du chat n'est **pas persisté** en V1 : la dernière version de la spec est réinjectée
    comme contexte à chaque échange.
- **Conséquence** : pas de table de messages. Recharger la page perd la conversation, jamais la spec.

### D-009 — Schéma d'un ticket et règles du planificateur

- **Contexte** : #9 définit le ticket ; la logique pure est livrée tôt par la voie A.
- **Décision** :
  - Ticket planifié : `key` (« T1 », « T2 »… local au plan), `title` (≤ 80 caractères), `description`,
    `acceptanceCriteria` (1 à 6, chacun vérifiable par un test ou une commande), `dependsOn` (liste de `key`),
    `risk` (D-010), `files` (chemins ou globs indicatifs, ≤ 15).
  - Plan : 1 à 30 tickets. Un ticket = un objectif, une PR de taille raisonnable (cible < 400 lignes modifiées).
  - L'ordre d'exécution est un tri topologique ; ex aequo départagés par l'ordre du plan. Une dépendance inconnue
    ou circulaire est une erreur typée (`unknown_dependency`, `dependency_cycle`), le plan est refusé.
  - Le plan brouillon est stocké dans `tickets` sans `external_id` ; l'écran de revue modifie ces lignes ;
    « Créer les tickets » les envoie à GitHub (#10). Un ticket sans `external_id` n'existe pas chez le fournisseur.
- **Conséquence** : « aucun ticket créé sans validation » est garanti par la présence ou l'absence d'`external_id`.

### D-010 — Niveaux de risque et ce qu'ils déclenchent

- **Contexte** : le risque pilote le merge automatique (#12) et les évals (#16).
- **Décision** : valeurs `low | medium | high` dans le code, « faible / moyen / élevé » dans l'interface, libellés
  GitHub `risk:low`, `risk:medium`, `risk:high`. Le planificateur propose, l'humain peut changer à la revue.
  Au moment de la PR, le risque effectif est le plus élevé entre : le risque du ticket ; `medium` si la PR dépasse
  400 lignes modifiées ; `high` si elle touche un chemin interdit (D-012).
  - `low` : merge automatique si la politique l'autorise et si les conditions de D-011 sont réunies.
  - `medium` : validation humaine obligatoire.
  - `high` : validation humaine obligatoire ; ne peut **jamais** être mis en merge automatique (refusé par le schéma
    de politique).
- **Conséquence** : la décision de merge est une fonction pure du cœur, testée et évaluée.

### D-011 — Merge automatique par défaut

- **Contexte** : #12 parle de « faible seulement par défaut » ; prudence requise au démarrage.
- **Décision** : à la création d'un projet, le merge automatique est **désactivé**. Quand l'humain l'active, la
  valeur par défaut est `["low"]` ; `medium` peut être ajouté, `high` jamais. Conditions toujours obligatoires :
  CI verte (tous les checks requis), branche principale protégée (vérifiée par le champ `protected` de
  `GET /repos/{owner}/{repo}/branches/{branch}` et par `GET /repos/{owner}/{repo}/rules/branches/{branch}`, qui ne
  demandent pas la permission Administration), aucun chemin interdit
  modifié, projet actif, budget non dépassé. Chaque décision (merge ou attente) écrit un événement
  `merge.decided` avec sa raison.
- **Conséquence** : un projet neuf ne merge rien seul ; le merge auto est un choix explicite, tracé
  (`policy.updated`).

### D-012 — Chemins interdits par défaut

- **Contexte** : #12 demande des chemins interdits configurables.
- **Décision** : liste par défaut `.github/**`, `**/migrations/**`, `**/.env*`, `vercel.json`, `CODEOWNERS`.
  Syntaxe glob limitée à `*` et `**`, implémentée dans `core` sans dépendance (fonction pure testée).
- **Conséquence** : toucher un de ces chemins rend la PR `high` (D-010).

### D-013 — Liste blanche de commandes par défaut

- **Contexte** : #11 applique une liste blanche issue de la politique.
- **Décision** : liste par défaut, sous forme de préfixes : `pnpm install`, `pnpm lint`, `pnpm typecheck`,
  `pnpm test`, `pnpm build`, `git status`, `git diff`, `git add`, `git commit`, `git checkout`, `git push`.
  Elle est traduite en `allowed_tools` de `claude-code-action`. Tout le reste est refusé.
- **Conséquence** : un dépôt produit sans pnpm doit adapter sa liste dans les réglages du projet.

### D-014 — Schéma de la politique d'un projet

- **Contexte** : `policies.rules` est un `jsonb` validé côté domaine.
- **Décision** : un seul schéma Zod `ProjectPolicy` dans `core`, avec valeurs par défaut :
  `autoMerge { enabled: false, levels: ["low"] }`, `forbiddenPaths` (D-012), `allowedCommands` (D-013),
  `monthlyBudgetUsd: 20`, `maxAttempts: 2`, `autoStart: false` (D-021). La politique est créée avec le projet.
  Toute modification écrit `policy.updated` avec l'avant/après.
- **Conséquence** : `policies.rules` ne contient que des règles ; le choix du fournisseur IA est une colonne de
  `projects` (D-016).

### D-015 — Plafond de coûts par défaut

- **Contexte** : #17 refuse une exécution qui dépasserait le plafond mensuel.
- **Décision** : plafond par défaut **20 USD par mois et par projet**, mois civil UTC. Le coût consommé est la
  somme des appels IA de Ground Control (`llm.call`) et des exécutions d'agent (`runs`). Avant chaque exécution,
  refus si `consommé + estimation` dépasse le plafond, avec une estimation forfaitaire de 2 USD par exécution
  d'agent. Alerte dans l'interface à 80 %. Les montants sont stockés en **micro-dollars entiers** (`cost_micro_usd`),
  jamais en flottants.
- **Conséquence** : plafond atteint = plus aucune exécution ni appel IA jusqu'au mois suivant ou à un relèvement
  manuel (tracé).

### D-016 — Fournisseur IA et modèles par défaut

- **Contexte** : #7 gère Anthropic, OpenAI, DeepSeek au choix par projet.
- **Décision** : fournisseur par défaut **Anthropic**, modèle `claude-opus-5-5` pour le chat et le planificateur,
  stockés dans les colonnes `projects.llm_provider` et `projects.llm_model` (révision à la demande du PO).
  Le catalogue des modèles (identifiant, fournisseur, prix par million de jetons, `supportsTools`,
  `supportsStructuredOutput`) est un fichier versionné dans `packages/connectors` ; il est la seule source des prix.
  Les tâches qui exigent l'appel d'outils (chat, planificateur) refusent un modèle `supportsTools: false`
  (ex. DeepSeek R1) avec l'erreur typée `model_lacks_tools`. Les sorties structurées passent par la sortie JSON
  native du fournisseur ou par `tool_choice: auto`, **jamais par un appel d'outil forcé** (`claude-opus-5-5`
  refuse `tool_choice` `any` ou `tool`) ; #7 le vérifie avec la version installée de `@ai-sdk/anthropic`. L'agent qui code dans la CI utilise Claude Code avec
  le modèle par défaut de l'action.
- **Conséquence** : ajouter un modèle = une ligne de catalogue et un test, pas de changement du cœur.

### D-017 — Clé IA manquante

- **Contexte** : chaque appel utilise la clé du projet.
- **Décision** : pas de clé de secours, pas de clé fournie par Ground Control, pas de bascule automatique vers un
  autre fournisseur. L'action est refusée avec l'erreur typée `missing_llm_key` ; l'interface affiche « Aucune clé
  {fournisseur} pour ce projet » et un lien vers les réglages des connexions. Une clé rejetée par le fournisseur
  (401) donne `invalid_llm_key` et un événement `connection.invalid`.
- **Conséquence** : aucune facture IA ne peut atterrir sur un autre compte que celui de l'utilisateur.

### D-018 — Bouton d'arrêt

- **Contexte** : #17 exige l'arrêt complet en moins d'une minute.
- **Décision** : le bouton, dans une Server Action synchrone (pas de file d'attente) :
  1. passe le projet en `paused` (écrit en premier, effet immédiat sur toute nouvelle décision) ;
  2. annule les exécutions GitHub Actions en cours du projet ;
  3. retire le libellé `ready` de tous les tickets ouverts ;
  4. suspend le merge automatique et les appels IA.
     Chaque étape écrit son résultat (`project.paused`, `run.cancelled`…). Une étape en échec est affichée et peut
     être relancée. Les PR ouvertes ne sont ni fermées ni modifiées. La reprise est manuelle (« Reprendre ») et ne
     remet pas les libellés `ready`.
- **Conséquence** : tout point d'entrée (webhook, cron, action) vérifie d'abord `status = active`.

### D-019 — Granularité du journal

- **Contexte** : `events` est en ajout seul et alimente le journal et le tableau de bord.
- **Décision** : un événement par **changement d'état ou décision**, jamais par ligne de log ou jeton. Type au
  format `domaine.verbe_au_passé` : `project.created`, `project.paused`, `project.resumed`, `policy.updated`,
  `connection.added`, `connection.removed`, `connection.invalid`, `spec.version_created`, `spec.approved`,
  `plan.generated`, `ticket.created`, `ticket.ready`, `run.started`, `run.finished`, `run.cancelled`,
  `merge.decided`, `deploy.status_changed`, `llm.call`, `budget.alert`, `budget.exceeded`, `system.daily_tick`.
  L'acteur est porté par les colonnes `actor_type` (`human | agent | system`) et `actor_id` (D-004), pour pouvoir
  filtrer le journal. Le `payload` est validé par un schéma Zod par type (union discriminée dans `core`) et
  contient, pour une décision, `reason`. Jamais de secret ni de
  prompt complet ; `llm.call` porte fournisseur, modèle, jetons, coût, durée.
- **Conséquence** : la liste des types est fermée ; un nouveau type = une modification du schéma dans `core`.

### D-020 — Statuts des tickets et libellés GitHub

- **Contexte** : `tickets.status` doit refléter GitHub.
- **Décision** : libellés créés par Ground Control dans le dépôt produit : `ground-control`, `ready`, `needs-human`,
  `risk:low`, `risk:medium`, `risk:high`. Correspondance : `todo` (issue ouverte, pas de PR) ; `in_progress`
  (exécution démarrée) ; `in_review` (PR ouverte) ; `done` (PR mergée ou issue fermée « completed ») ; `cancelled`
  (issue fermée « not planned »). GitHub fait foi : en cas d'écart, le webhook met à jour la table.
- **Conséquence** : les tickets créés à la main dans GitHub sans libellé `ground-control` sont ignorés.

### D-021 — Déclenchement des exécutions

- **Contexte** : le libellé `ready` déclenche le workflow (#11).
- **Décision** : par défaut (`autoStart: false`), c'est l'humain qui clique « Lancer » sur un ticket dont les
  dépendances sont `done` ; Ground Control pose alors `ready`. Avec `autoStart: true`, Ground Control pose `ready`
  dès que les dépendances sont terminées. Dans tous les cas : projet actif, budget disponible, et **une seule
  exécution à la fois par projet** en V1 (verrou Redis par ticket et par projet, #13).
- **Conséquence** : pas de conflits de merge entre agents en V1 ; le parallélisme est une évolution ultérieure.

### D-022 — Workflow agent dans le dépôt produit

- **Contexte** : #11 installe un workflow dans le dépôt produit et renvoie le résultat à Ground Control.
- **Décision** :
  - Le modèle de workflow vit dans ce dépôt (`templates/github/ground-control-agent.yml`). Ground Control
    l'installe en **ouvrant une PR** dans le dépôt produit ; l'humain la merge.
  - Agent : `anthropics/claude-code-action`, clé lue depuis le secret de dépôt `ANTHROPIC_API_KEY` (ou
    `CLAUDE_CODE_OAUTH_TOKEN`), que l'humain crée lui-même. Ground Control ne pousse aucun secret vers GitHub.
  - Retour du résultat : pas d'appel direct du workflow vers Ground Control. Le workflow publie un artefact
    `ground-control-run.json` (agent, modèle, durée, coût, PR) ; Ground Control reçoit le webhook GitHub signé
    `workflow_run.completed` et télécharge l'artefact via l'API.
  - **2 tentatives au total** (la première et une relance avec les logs), puis libellé `needs-human`.
- **Conséquence** : un seul secret de webhook (D-023) et aucun secret à afficher à l'utilisateur.

### D-023 — Connexion GitHub d'un projet et webhooks

- **Contexte** : #10 utilise un token fine-grained limité à un dépôt ; #17 audite sa portée.
- **Décision** :
  - Token fine-grained, **un seul dépôt**, permissions : Contents RW, Issues RW, Pull requests RW, Actions RW,
    Workflows RW, Webhooks RW, Checks R, Commit statuses R, Metadata R. Administration interdite.
  - À la connexion, Ground Control crée lui-même le webhook du dépôt vers `/api/webhooks/github/{projectId}` avec un
    secret aléatoire par projet, stocké dans Vault et jamais affiché. Événements : `issues`, `pull_request`,
    `check_suite`, `workflow_run`.
  - Signature `X-Hub-Signature-256` vérifiée (comparaison à temps constant) avant toute lecture du corps.
  - Audit (#17) : token classique (`ghp_`), accès à plusieurs dépôts ou permission Administration = alerte « token
    trop large » à la connexion (la connexion est enregistrée mais signalée).
- **Conséquence** : pas de GitHub App en V1 ; l'humain crée un token par dépôt produit.

### D-024 — Suivi des déploiements Vercel

- **Contexte** : #14 lie un merge à son déploiement.
- **Décision** : token Vercel par projet (connexion `vercel`) et identifiant du projet Vercel saisi dans les réglages.
  Après un merge sur la branche principale, Ground Control cherche le déploiement par SHA de commit, puis le suit
  par **interrogation via QStash** toutes les 60 s, 30 min au plus. Pas de webhook Vercel en V1. Statuts
  `building | ready | error | canceled` traduits en « en cours / réussi / échoué ». Un échec écrit
  `deploy.status_changed` et affiche une alerte sur le tableau de bord.
- **Conséquence** : coût QStash borné (30 messages max par merge).

### D-025 — Upstash : verrous, débit, tâches planifiées

- **Contexte** : #13.
- **Décision** : verrou Redis `lock:ticket:{id}` et `lock:project:{id}` (expiration 6 h, libéré à la fin du run).
  Limitation de débit : 30 appels IA par minute et par utilisateur ; webhooks non limités. Tâche quotidienne
  QStash à 06:00 UTC sur `/api/cron/daily` : passe en `failed` les runs `running` depuis plus de 6 h, recalcule les
  alertes de budget, écrit un `system.daily_tick` par projet actif (ce qui empêche aussi la mise en pause de
  Supabase). Signature QStash vérifiée sur chaque appel entrant.
- **Conséquence** : aucun serveur permanent.

### D-026 — Temps réel et notifications

- **Contexte** : #15.
- **Décision** : Supabase Realtime (`postgres_changes`) sur `events`, `runs` et `tickets`, filtré par projet, RLS
  appliquée. Notifications uniquement dans l'interface (badge « en attente de validation », alertes) ; pas
  d'e-mail en V1.
- **Conséquence** : une migration ajoute ces tables à la publication `supabase_realtime` (#15).

### D-027 — Stratégie de tests

- **Contexte** : aucun appel réseau réel ne doit avoir lieu en test.
- **Décision** :
  - **Unitaires (Vitest)** : logique du cœur avec les fakes de chaque port (livrés par #6 dans `packages/core`).
    Adaptateurs testés avec des dépendances injectées (`fetch` ou client Octokit factice, `MockLanguageModel` de
    l'AI SDK). Pas de nouvelle dépendance de mock HTTP sauf justification.
  - **Base (Vitest)** : Postgres local selon l'ADR 0002 (`pnpm test:db`).
  - **Bout en bout (Playwright)** : application lancée avec `E2E_TEST_MODE=1`, qui branche les fakes à la place des
    adaptateurs externes, et une route de connexion de test active uniquement dans ce mode (jamais en production).
    Le parcours OAuth GitHub réel n'est pas testé de bout en bout ; seule la redirection vers GitHub est vérifiée.
  - **Évals (#16)** : sur des sorties enregistrées (fixtures) en CI, donc déterministes et gratuites. Un script
    `pnpm evals:compare`, lancé à la main avec des clés locales, produit le comparatif Claude / GPT / DeepSeek et le
    committe en tableau Markdown. Outil : Vitest (pas de promptfoo, pour éviter une dépendance).
  - La CI échoue si un score d'éval baisse de plus de 0,02 (sur 1) par rapport au fichier de référence committé.
- **Conséquence** : `pnpm test` passe hors ligne. Toute modification de `.github/workflows/` reste soumise à
  validation humaine et est signalée dans la PR.

### D-028 — Langue et formats

- **Contexte** : l'utilisateur et le public cible sont francophones ; le code est en anglais.
- **Décision** : interface en **français**, chaînes écrites directement dans les composants, pas de bibliothèque
  d'i18n. Dates affichées en `fr-FR`, fuseau `Europe/Paris` ; stockage en UTC. Montants affichés en dollars US
  (devise de facturation des fournisseurs IA).
- **Conséquence** : passer à l'i18n plus tard demandera d'extraire les chaînes.

### D-029 — Erreurs typées

- **Contexte** : `AGENTS.md` exige des erreurs attendues sous forme de valeurs typées.
- **Décision** : type `Result<T, E>` maison dans `core` (`{ ok: true; value } | { ok: false; error }`), erreurs
  `{ code, message }` avec `code` en union de littéraux. Pas de bibliothèque (neverthrow ou autre). Les exceptions
  sont réservées aux bugs.
- **Conséquence** : les codes d'erreur (`missing_llm_key`, `dependency_cycle`, `budget_exceeded`…) sont la base
  des messages de l'interface.

### D-030 — Pages de l'application

- **Contexte** : plusieurs tickets ajoutent des écrans ; il faut une arborescence commune.
- **Décision** : `/login` ; `/projects` (liste, création) ; `/projects/[id]` (tableau de bord) ;
  `/projects/[id]/chat` (spec) ; `/projects/[id]/plan` (revue du plan) ; `/projects/[id]/reviews` (PR en attente) ;
  `/projects/[id]/journal` ; `/projects/[id]/settings` (connexions, politique, bouton d'arrêt aussi présent sur le
  tableau de bord). Routes API : `/api/webhooks/github/[projectId]`, `/api/qstash/*`, `/api/cron/daily`.
- **Conséquence** : pas de logique métier dans ces fichiers ; ils appellent le cœur.

### D-031 — Suppression de données

- **Contexte** : `events` empêche la suppression d'un projet (ADR 0002) ; `AGENTS.md` interdit de supprimer des
  données sans validation.
- **Décision** : pas de suppression ni d'archivage de projet en V1. Seules suppressions permises : une connexion
  (et son secret), un ticket du plan brouillon avant création chez GitHub.
- **Conséquence** : l'archivage de projet est une décision V2.

### D-032 — Ports supplémentaires dans le cœur

- **Contexte** : le PO propose d'ajouter des ports aux quatre d'`AGENTS.md` pour tester la logique sans base ni
  service externe.
- **Décision** : accepté. Ports ajoutés dans `packages/core`, chacun avec son fake testé : `SecretStore` (#5, #7),
  `EventLog` (ajout et lecture seulement, aucune méthode de modification), `SpecRepository`, `TicketRepository`,
  `RunRepository`, `ProjectRepository`, `LockProvider` (#13, #17), `Scheduler` (#13, #14). Les adaptateurs
  Drizzle vivent hors de `core` (dans `packages/db` ou `packages/connectors`), ceux de Vault et d'Upstash dans
  `packages/connectors`. Les ports sont documentés dans l'ADR 0003 livré par #6 ; #6 livre `SecretStore` et
  `EventLog`, les autres arrivent avec leur ticket.
- **Conséquence** : `core` reste sans dépendance externe ; les règles (merge, budget, arrêt) sont testées avec des
  fakes.

### D-033 — Résolution des imports entre packages internes

- **Contexte** : Turbopack (Next 16) ne résout pas les imports relatifs `./x.js` vers `./x.ts` dans les packages
  internes, même avec `transpilePackages`. Tout import d'exécution de `@ground-control/core` depuis `apps/web`
  casse donc le build, ce qui bloque #5, #8 et #9.
- **Décision** : option (c). Dans tous les packages internes, les imports relatifs se font **sans extension**, avec
  `moduleResolution: "Bundler"` (et `module: "ESNext"`). Pas d'étape de build ni de `dist` : les `exports`
  pointent sur les sources `.ts` et les packages ne sont jamais publiés. `tsc --noEmit` reste le contrôle de types.
  Le code des packages ne s'exécute qu'à travers un bundler ou un chargeur TypeScript (Next, Vitest, drizzle-kit).
  Si un script doit lancer ce code directement, il passe par Vitest ou par un chargeur justifié dans sa PR,
  jamais par Node seul. ADR 0004 porté par #5 (Dev B), qui convertit les imports existants.
- **Conséquence** : un seul style d'import partout. Les imports `.js` existants sont convertis en une seule fois
  dans #5.

## Comptes et configuration à faire par l'humain

Rien de ceci ne peut être fait par les agents. Les variables vont dans `.env` (local, jamais committé) et dans les
variables d'environnement Vercel ; `.env.example` est mis à jour par le ticket qui les introduit.

| Quoi                                    | Action                                                                                                                                                   | Variables / réglages                                                                                     | Ticket   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------- |
| Projet Supabase                         | Créer le projet (région UE), récupérer les chaînes de connexion et les clés                                                                              | `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | #3, #4   |
| Postgres local de test                  | `docker run --rm -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:17`                                                                                 | `TEST_DATABASE_URL`                                                                                      | #3       |
| GitHub OAuth App                        | Créer l'OAuth App (callback `https://<ref>.supabase.co/auth/v1/callback`), saisir client ID et secret dans Supabase → Auth → Providers → GitHub          | Dans Supabase : Site URL (domaine Vercel) et Redirect URLs (`http://localhost:3000/**`, domaine Vercel)  | #4       |
| Supabase Vault                          | Vérifier que l'extension `supabase_vault` est activée                                                                                                    | —                                                                                                        | #5       |
| Clés IA                                 | Créer les clés Anthropic, OpenAI, DeepSeek ; les saisir dans l'interface (par projet). Copie locale seulement pour `pnpm evals:compare`                  | Local uniquement : `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`                             | #7, #16  |
| Dépôt produit de test                   | Créer un dépôt bac à sable (ex. `ground-control-sandbox`), protéger `main` (PR obligatoire, checks requis)                                               | —                                                                                                        | #10, #12 |
| Token GitHub fine-grained               | Un token par dépôt produit, permissions de D-023, saisi dans l'interface                                                                                 | —                                                                                                        | #10      |
| URL publique de l'application           | Domaine Vercel stable, utilisé pour les URL de webhooks                                                                                                  | `NEXT_PUBLIC_APP_URL`                                                                                    | #10      |
| Secret de l'agent dans le dépôt produit | Créer le secret de dépôt `ANTHROPIC_API_KEY` (ou `CLAUDE_CODE_OAUTH_TOKEN`) ; merger la PR qui installe le workflow                                      | Secrets GitHub du dépôt produit                                                                          | #11      |
| Upstash Redis                           | Créer une base Redis                                                                                                                                     | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                     | #13      |
| Upstash QStash                          | Activer QStash, créer la planification quotidienne vers `/api/cron/daily`                                                                                | `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`                                  | #13, #14 |
| Vercel                                  | Projet Ground Control lié au dépôt (fait en #2), variables ci-dessus ; pour chaque produit : token Vercel et ID du projet Vercel saisis dans l'interface | —                                                                                                        | #2, #14  |
| Mode e2e                                | Rien à créer ; ne jamais définir cette variable sur Vercel                                                                                               | `E2E_TEST_MODE`                                                                                          | #4       |
| Dépôt Ground Control                    | Protéger `main` et `dev` (PR obligatoire, CI requise) ; valider toute modification de `.github/workflows/`                                               | —                                                                                                        | —        |
