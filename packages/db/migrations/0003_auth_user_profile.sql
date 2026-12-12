-- Crée le profil applicatif (public.users) à la première connexion, c'est-à-dire à la création
-- de la ligne auth.users par Supabase Auth. Les métadonnées viennent du fournisseur GitHub.
-- SECURITY DEFINER : la table users n'a pas de règle INSERT pour les rôles de l'API.
CREATE FUNCTION "public"."handle_new_auth_user"() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, github_login, display_name, avatar_url)
  VALUES (
    NEW.id,
    coalesce(NEW.raw_user_meta_data ->> 'user_name', NEW.raw_user_meta_data ->> 'preferred_username'),
    coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW EXECUTE FUNCTION "public"."handle_new_auth_user"();--> statement-breakpoint
-- La fonction n'est appelée que par le trigger : personne ne doit pouvoir l'exécuter directement.
REVOKE EXECUTE ON FUNCTION "public"."handle_new_auth_user"() FROM PUBLIC, "anon", "authenticated", "service_role";
