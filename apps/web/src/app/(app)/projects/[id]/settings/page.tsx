import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { requireCurrentUser } from "@/lib/auth/server";
import { CONNECTION_PROVIDERS, providerLabels } from "@/lib/connections/form";
import { getConnectionGateway } from "@/lib/connections/gateway";
import { connectionErrorMessage } from "@/lib/connections/messages";
import { listProjectConnections } from "@/lib/connections/use-cases";
import { addConnectionAction, removeConnectionAction } from "./actions";

export const metadata: Metadata = { title: "Réglages · Ground Control" };

type SettingsPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function ProjectSettingsPage({ params, searchParams }: SettingsPageProps) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireCurrentUser()]);
  const gateway = getConnectionGateway();
  const projectName = await gateway.findProjectName(user.id, id).catch(() => null);
  if (!projectName) notFound();

  const connections = await listProjectConnections(gateway, user.id, id);
  const error = connectionErrorMessage(typeof query.error === "string" ? query.error : null);

  return (
    <>
      <PageHeader title="Réglages" description={`Connexions du projet ${projectName}.`} />
      {error ? (
        <p
          role="alert"
          className="mb-6 rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <section aria-labelledby="connections-title" className="space-y-4">
        <h2 id="connections-title" className="text-lg font-medium">
          Connexions
        </h2>
        {connections.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune connexion pour le moment.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {connections.map((connection) => (
              <li key={connection.id} className="flex items-center justify-between gap-4 p-3">
                <div className="text-sm">
                  <span className="font-medium">{providerLabels[connection.provider]}</span>
                  {connection.label ? <span> · {connection.label}</span> : null}
                  <span className="ml-2 font-mono text-muted-foreground">
                    ••••{connection.secretHint}
                  </span>
                </div>
                <form action={removeConnectionAction.bind(null, id, connection.id)}>
                  <Button type="submit" variant="outline" size="sm">
                    Supprimer {providerLabels[connection.provider]}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <form action={addConnectionAction.bind(null, id)} className="grid max-w-md gap-3">
          <label className="grid gap-1 text-sm">
            Fournisseur
            <select name="provider" required className="rounded-md border bg-background p-2">
              {CONNECTION_PROVIDERS.map((provider) => (
                <option key={provider} value={provider}>
                  {providerLabels[provider]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Libellé (facultatif)
            <input name="label" maxLength={60} className="rounded-md border bg-background p-2" />
          </label>
          <label className="grid gap-1 text-sm">
            Clé ou token
            <input
              name="secret"
              type="password"
              required
              autoComplete="off"
              className="rounded-md border bg-background p-2"
            />
          </label>
          <div>
            <Button type="submit">Ajouter la connexion</Button>
          </div>
        </form>
      </section>
    </>
  );
}
