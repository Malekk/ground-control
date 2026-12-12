import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import type { AuthClient, AuthenticatedUser } from "./types";

// Métadonnées renvoyées par le fournisseur GitHub de Supabase Auth.
const githubMetadataSchema = z.object({
  user_name: z.string().optional(),
  preferred_username: z.string().optional(),
  full_name: z.string().optional(),
  name: z.string().optional(),
  avatar_url: z.string().optional(),
});

export function toAuthenticatedUser(user: Pick<User, "id" | "user_metadata">): AuthenticatedUser {
  const parsed = githubMetadataSchema.safeParse(user.user_metadata ?? {});
  const metadata = parsed.success ? parsed.data : {};
  return {
    id: user.id,
    githubLogin: metadata.user_name ?? metadata.preferred_username ?? null,
    displayName: metadata.full_name ?? metadata.name ?? null,
    avatarUrl: metadata.avatar_url ?? null,
  };
}

/**
 * Utilisateur connecté, validé auprès du serveur Supabase Auth (`getUser`, et non `getSession`
 * qui se contente de lire le cookie sans le vérifier). `null` si personne n'est connecté.
 */
export async function getAuthenticatedUser(auth: AuthClient): Promise<AuthenticatedUser | null> {
  const { data, error } = await auth.getUser();
  if (error || !data.user) return null;
  return toAuthenticatedUser(data.user);
}
