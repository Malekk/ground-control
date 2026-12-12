import { connection } from "next/server";
import type { ReactNode } from "react";
import { AppNavigation } from "@/components/app-navigation";
import { requireCurrentUser } from "@/lib/auth/server";

// Pages de l'application : réservées aux utilisateurs connectés.
export default async function AppLayout({ children }: { children: ReactNode }) {
  // Pages liées à la session : rendues à chaque requête, jamais prérendues au build.
  await connection();
  const user = await requireCurrentUser();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppNavigation userLabel={user.githubLogin ?? user.displayName ?? "Compte"} />
      <main className="flex-1 p-6 md:p-10">{children}</main>
    </div>
  );
}
