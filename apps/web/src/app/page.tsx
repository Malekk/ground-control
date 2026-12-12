import Link from "next/link";
import { Button } from "@/components/ui/button";

// Page d'accueil publique.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-semibold">Ground Control</h1>
      <p className="text-muted-foreground">
        Des agents IA transforment une idée en spec, en tickets, en pull requests et en
        déploiements, dans les limites que vous fixez.
      </p>
      <div>
        <Button asChild>
          <Link href="/projects">Ouvrir Ground Control</Link>
        </Button>
      </div>
    </main>
  );
}
