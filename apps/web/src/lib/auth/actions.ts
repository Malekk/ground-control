"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { LOGIN_PATH } from "./paths";
import { signOutUser, startGitHubSignIn } from "./sign-in";

/** Origine publique de la requête (localhost, domaine Vercel ou URL de préproduction). */
async function requestOrigin(): Promise<string> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const protocol =
    headerList.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

export async function signInWithGitHub(formData: FormData): Promise<void> {
  const next = formData.get("next");
  const supabase = await createSupabaseServerClient();
  const result = await startGitHubSignIn(supabase.auth, {
    origin: await requestOrigin(),
    next: typeof next === "string" ? next : null,
  });
  if (!result.ok) redirect(`${LOGIN_PATH}?error=${result.error.code}`);
  redirect(result.value.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const result = await signOutUser(supabase.auth);
  if (!result.ok) redirect(`${LOGIN_PATH}?error=${result.error.code}`);
  redirect(LOGIN_PATH);
}
