import { type NextRequest, NextResponse } from "next/server";
import { LOGIN_PATH, sanitizeRedirectPath } from "@/lib/auth/paths";
import { completeSignIn } from "@/lib/auth/sign-in";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Retour du fournisseur OAuth : échange du code contre une session, puis redirection.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const supabase = await createSupabaseServerClient();
  const result = await completeSignIn(supabase.auth, {
    code: searchParams.get("code"),
    flowId: searchParams.get("sb_flow_id"),
  });

  const target = result.ok
    ? sanitizeRedirectPath(searchParams.get("next"))
    : `${LOGIN_PATH}?error=${result.error.code}`;
  return NextResponse.redirect(new URL(target, request.nextUrl.origin));
}
