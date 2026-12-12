import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "../auth/session";
import type { AuthenticatedUser } from "../auth/types";
import { getSupabaseConfig } from "./config";

/**
 * Rafraîchit la session Supabase pour la requête et recopie les cookies mis à jour
 * sur la réponse. Renvoie aussi l'utilisateur, validé auprès de Supabase Auth.
 */
export async function refreshSession(
  request: NextRequest,
): Promise<{ response: NextResponse; user: AuthenticatedUser | null }> {
  const { url, anonKey } = getSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const user = await getAuthenticatedUser(supabase.auth);
  return { response, user };
}
