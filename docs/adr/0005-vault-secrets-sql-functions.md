# ADR 0005 : coffre de secrets par fonctions SQL `SECURITY DEFINER`

- Statut : accepté
- Date : 2026-12-12
- Ticket : #5 (décisions produit D-005, D-006, D-032)

## Contexte

Les tokens GitHub et Vercel et les clés d'IA doivent être chiffrés (Supabase Vault). `connections` ne garde
qu'une référence. Supprimer une connexion doit supprimer le secret **dans la même transaction**, et l'ajout
comme la suppression sont journalisés (`connection.added`, `connection.removed`).

## Décision

- Schéma `private`, non exposé par l'API Supabase. Il contient des fonctions `SECURITY DEFINER`
  (`search_path` vide), exécutables par `service_role` uniquement (droits retirés à `PUBLIC`, `anon` et
  `authenticated`) :
  - `vault_create_secret`, `vault_read_secret`, `vault_delete_secret` : port `SecretStore`, adaptateur
    `VaultSecretStore` dans `packages/connectors` ;
  - `create_connection` et `delete_connection` : secret, ligne `connections` et événement en une seule
    transaction. Elles vérifient que l'utilisateur possède le projet.
- Le serveur appelle ces fonctions par la connexion Postgres (`DATABASE_URL`), dans une transaction en
  `set local role service_role` (`withServiceRole`, module `@ground-control/db/system`). La clé
  `SUPABASE_SERVICE_ROLE_KEY` n'est donc pas nécessaire : RPC et Drizzle ne pourraient pas partager une
  transaction.
- Lecture des connexions par `withUserContext` (RLS réelle, D-005). Seuls le libellé et les 4 derniers
  caractères (`connections.secret_hint`) sont affichés.
- Erreurs : seul le code SQLSTATE est lu (`pgErrorCode`). Le message et le détail d'une erreur Postgres peuvent
  contenir la ligne insérée, donc le secret : ils ne sont jamais recopiés ni journalisés.
- Une seule connexion par fournisseur et par projet : une deuxième clé est refusée (`conflict`). Pour la
  remplacer, on supprime d'abord la connexion existante.
- Shim de test (`packages/db/test/supabase-shim.sql`) : schéma `vault` avec les mêmes table, index unique partiel
  sur `name`, signature de `vault.create_secret` et vue `vault.decrypted_secrets` que l'extension
  `supabase_vault` 0.3.x, mais **sans chiffrement**.

## Conséquences

- Aucune requête utilisateur ne peut lire `vault.secrets`. Même un oubli de contrôle côté application est
  rattrapé par la vérification du propriétaire dans les fonctions.
- Le shim ne teste pas le chiffrement réel. Il faut vérifier sur le projet Supabase que l'extension
  `supabase_vault` est activée, et que le rôle qui applique les migrations peut appeler `vault.create_secret`.
- Les journaux Postgres du fournisseur peuvent contenir les paramètres d'une requête en erreur, selon
  `log_min_error_statement`. Les valeurs par défaut de Supabase n'y journalisent pas les paramètres, mais c'est à
  vérifier par l'humain.
