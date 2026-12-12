"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authenticatedAction } from "@/lib/auth/server";
import { getConnectionGateway } from "@/lib/connections/gateway";
import { addConnection, removeConnection } from "@/lib/connections/use-cases";
import { serverLogger } from "@/lib/server/logger";

const idSchema = z.uuid();

function settingsPath(projectId: string, error?: string): string {
  const path = `/projects/${projectId}/settings`;
  return error ? `${path}?error=${error}` : path;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Ajout d'une connexion. Ne renvoie jamais le secret : redirection vers la page des réglages. */
export async function addConnectionAction(projectId: string, formData: FormData): Promise<void> {
  if (!idSchema.safeParse(projectId).success) redirect("/projects");
  const result = await authenticatedAction((user) =>
    addConnection(
      { gateway: getConnectionGateway(), logger: serverLogger },
      {
        userId: user.id,
        projectId,
        form: {
          provider: field(formData, "provider"),
          label: field(formData, "label"),
          secret: field(formData, "secret"),
        },
      },
    ),
  );
  if (!result.ok) redirect(settingsPath(projectId, result.error.code));
  revalidatePath(settingsPath(projectId));
  redirect(settingsPath(projectId));
}

/** Suppression d'une connexion et de son secret. */
export async function removeConnectionAction(
  projectId: string,
  connectionId: string,
): Promise<void> {
  if (!idSchema.safeParse(projectId).success || !idSchema.safeParse(connectionId).success) {
    redirect("/projects");
  }
  const result = await authenticatedAction((user) =>
    removeConnection(
      { gateway: getConnectionGateway(), logger: serverLogger },
      { userId: user.id, projectId, connectionId },
    ),
  );
  if (!result.ok) redirect(settingsPath(projectId, result.error.code));
  revalidatePath(settingsPath(projectId));
  redirect(settingsPath(projectId));
}
