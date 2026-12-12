import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { signInWithGitHub } from "@/lib/auth/actions";
import { loginErrorMessage } from "@/lib/auth/messages";
import { sanitizeRedirectPath } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Connexion · Ground Control" };

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = sanitizeRedirectPath(typeof params.next === "string" ? params.next : null);
  const error = loginErrorMessage(typeof params.error === "string" ? params.error : null);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Connexion</h1>
        <p className="text-sm text-muted-foreground">
          Connectez-vous à Ground Control avec votre compte GitHub.
        </p>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      <form action={signInWithGitHub}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" className="w-full">
          Se connecter avec GitHub
        </Button>
      </form>
    </main>
  );
}
