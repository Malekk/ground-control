# Tests de bout en bout (Playwright)

Aucun appel réseau vers un service réel (D-027). L'application tourne avec `E2E_TEST_MODE=1` et ses services
externes sont remplacés par des faux locaux.

## Lancer les tests en local

```bash
pnpm --filter @ground-control/web exec playwright install chromium   # une seule fois
pnpm test:e2e
```

`playwright.config.ts` démarre lui-même :

1. le faux Supabase Auth (`e2e/fake-supabase/server.ts`, port 54329) ;
2. `next dev` sur le port 3100, avec `NEXT_PUBLIC_SUPABASE_URL` pointé vers ce faux serveur et `E2E_TEST_MODE=1`.

Aucun fichier `.env` n'est nécessaire.

## Authentification

Les appels à Supabase Auth partent aussi du serveur Next (proxy, callback, Server Components) : `page.route` ne
suffit pas. Le faux serveur imite les routes GoTrue utilisées (`/auth/v1/authorize`, `/token`, `/user`,
`/logout`) et vérifie le PKCE. L'autorisation GitHub est immédiate et connecte toujours `octocat`. Le vrai
parcours OAuth GitHub n'est pas testé de bout en bout : seule la demande de redirection vers GitHub est vérifiée
(tests unitaires de `startGitHubSignIn`).

## Brancher un nouveau fake

- **Service appelé par le serveur Next via HTTP** : ajouter un faux serveur dans `e2e/<service>/server.ts`,
  l'ajouter à `webServer` dans `playwright.config.ts` et pointer l'application dessus par sa variable d'URL
  (à documenter dans `.env.example`).
- **Port du cœur** (GitHub, LLM, Vault…) : à l'endroit où l'adaptateur est construit, choisir le fake de
  `@ground-control/core/testing` quand `isE2ETestMode()` (`src/lib/e2e/test-mode.ts`) vaut `true`.
  Ce mode refuse de démarrer sur Vercel (`VERCEL` défini, préproduction comprise) et avec `NODE_ENV=production` :
  les e2e tournent avec `next dev`.

## CI

Les e2e ne tournent pas encore en CI : l'ajout d'une étape dans `.github/workflows/` attend une validation humaine.
