-- Coffre de secrets (D-006) : les secrets vivent dans Supabase Vault, jamais dans les tables applicatives.
-- Toutes les opérations passent par des fonctions SECURITY DEFINER du schéma `private` (non exposé par l'API),
-- exécutables par service_role uniquement. Les erreurs ne recopient jamais le secret.
CREATE SCHEMA IF NOT EXISTS "private";--> statement-breakpoint
REVOKE ALL ON SCHEMA "private" FROM PUBLIC, "anon", "authenticated";--> statement-breakpoint
GRANT USAGE ON SCHEMA "private" TO "service_role";--> statement-breakpoint

-- Port SecretStore : écriture, lecture et suppression d'un secret isolé.
CREATE FUNCTION "private"."vault_create_secret"(p_name text, p_secret text, p_description text DEFAULT '')
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN vault.create_secret(p_secret, p_name, coalesce(p_description, ''));
END;
$$;--> statement-breakpoint
CREATE FUNCTION "private"."vault_read_secret"(p_secret_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = p_secret_id
$$;--> statement-breakpoint
CREATE FUNCTION "private"."vault_delete_secret"(p_secret_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM vault.secrets WHERE id = p_secret_id;
  RETURN FOUND;
END;
$$;--> statement-breakpoint

-- Connexions : secret, ligne `connections` et événement du journal dans la même transaction.
-- L'appelant indique l'utilisateur ; la fonction vérifie qu'il possède le projet (défense en profondeur).
CREATE FUNCTION "private"."create_connection"(
  p_user_id uuid,
  p_project_id uuid,
  p_provider public.connection_provider,
  p_label text,
  p_secret text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret_id uuid;
  v_connection_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.projects WHERE id = p_project_id AND owner_id = p_user_id) THEN
    RAISE EXCEPTION 'project not found or not owned' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (SELECT 1 FROM public.connections WHERE project_id = p_project_id AND provider = p_provider) THEN
    RAISE EXCEPTION 'connection already exists' USING ERRCODE = 'unique_violation';
  END IF;
  IF p_secret IS NULL OR length(p_secret) < 8 THEN
    RAISE EXCEPTION 'secret too short' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  v_secret_id := vault.create_secret(
    p_secret,
    'connection:' || p_project_id::text || ':' || p_provider::text,
    'Ground Control connection'
  );

  INSERT INTO public.connections (project_id, provider, label, vault_secret_id, secret_hint)
  VALUES (p_project_id, p_provider, p_label, v_secret_id, right(p_secret, 4))
  RETURNING id INTO v_connection_id;

  INSERT INTO public.events (project_id, type, payload, actor_type, actor_id)
  VALUES (
    p_project_id,
    'connection.added',
    jsonb_build_object('provider', p_provider, 'label', p_label),
    'human',
    p_user_id::text
  );

  RETURN v_connection_id;
END;
$$;--> statement-breakpoint
CREATE FUNCTION "private"."delete_connection"(p_user_id uuid, p_connection_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_project_id uuid;
  v_provider public.connection_provider;
  v_secret_id uuid;
BEGIN
  DELETE FROM public.connections c
  USING public.projects p
  WHERE c.id = p_connection_id AND p.id = c.project_id AND p.owner_id = p_user_id
  RETURNING c.project_id, c.provider, c.vault_secret_id INTO v_project_id, v_provider, v_secret_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  DELETE FROM vault.secrets WHERE id = v_secret_id;

  INSERT INTO public.events (project_id, type, payload, actor_type, actor_id)
  VALUES (
    v_project_id,
    'connection.removed',
    jsonb_build_object('provider', v_provider),
    'human',
    p_user_id::text
  );

  RETURN true;
END;
$$;--> statement-breakpoint

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA "private" FROM PUBLIC, "anon", "authenticated";--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA "private" TO "service_role";
