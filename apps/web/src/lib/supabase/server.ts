import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

/**
 * Client Supabase côté serveur (Server Components, Server Actions, Route Handlers),
 * lié aux cookies de la requête courante.
 */
export async function createSupabaseServerClient() {
  // Lire les cookies d'abord : la route devient dynamique et n'est jamais prérendue au build,
  // donc la configuration n'est exigée qu'à l'exécution.
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un Server Component : écriture impossible. Le proxy rafraîchit la session.
        }
      },
    },
  });
}
