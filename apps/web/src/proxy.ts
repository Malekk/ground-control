import { type NextRequest, NextResponse } from "next/server";
import { decideAccess } from "@/lib/auth/paths";
import { refreshSession } from "@/lib/supabase/proxy";

/**
 * Rafraîchit la session à chaque requête et renvoie vers la connexion toute page non publique
 * demandée sans session. Les pages et Server Actions vérifient aussi l'utilisateur côté serveur.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { response, user } = await refreshSession(request);

  const decision = decideAccess(pathname, search, user !== null);
  if (decision.type === "allow") return response;

  // La redirection garde les cookies de session éventuellement rafraîchis.
  const redirect = NextResponse.redirect(new URL(decision.to, request.nextUrl.origin));
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}

export const config = {
  // Tout sauf les fichiers statiques et les images optimisées.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
