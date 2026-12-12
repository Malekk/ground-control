# ADR 0004 : imports entre packages internes sans extension

- Statut : accepté
- Date : 2026-12-12
- Ticket : #5 (décision produit D-033)

## Contexte

Les packages internes (`core`, `db`, `connectors`…) étaient compilés en `NodeNext` avec des imports relatifs
`./x.js` qui pointent vers des sources `./x.ts`. Turbopack (Next 16) ne résout pas cette correspondance, même avec
`transpilePackages` : tout import d'exécution de `@ground-control/core` depuis `apps/web` cassait le build
(« Module not found: Can't resolve './domain/common.js' »). Vitest, lui, la résolvait, si bien que les tests ne
détectaient pas le problème.

## Décision

- `tsconfig.base.json` : `module: "ESNext"` et `moduleResolution: "Bundler"` pour tous les packages.
- Imports relatifs **sans extension** partout (`import { ok } from "./result"`).
- Pas d'étape de build ni de `dist` : les `exports` des `package.json` pointent sur les sources `.ts`,
  `tsc --noEmit` reste le contrôle de types, les packages ne sont jamais publiés.
- Le code des packages ne s'exécute qu'à travers un bundler ou un chargeur TypeScript (Next.js, Vitest,
  drizzle-kit), jamais avec Node seul. Un script qui en aurait besoin passe par Vitest ou par un chargeur justifié
  dans sa PR.

## Conséquences

- Un seul style d'import, compris par Next.js, Vitest et `tsc`.
- `apps/web` importe le cœur à l'exécution (`ok`/`err`, fakes, etc.) ; `pnpm build` le vérifie.
- `node fichier.ts` ne fonctionne pas sur le code des packages (résolution sans extension). Les fichiers lancés
  directement par Node (ex. `apps/web/e2e/fake-supabase/server.ts`) n'importent aucun module relatif.
- Les branches ouvertes avant cette conversion doivent retirer les `.js` de leurs nouveaux imports au rebase.
