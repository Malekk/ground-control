import { expect, test } from "@playwright/test";

// Projet fictif du mode e2e (src/lib/connections/gateway.ts) : passerelle en mémoire, aucun coffre réel.
const SETTINGS = "/projects/00000000-0000-4000-8000-0000000000aa/settings";
const SECRET = "sk-ant-api03-e2e-fake-secret-value-WXYZ";

test("adding then removing a connection only ever shows the last four characters", async ({
  page,
}) => {
  await page.goto(SETTINGS);
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  await expect(page).toHaveURL(new RegExp(`${SETTINGS}$`));
  await expect(page.getByText("Aucune connexion pour le moment.")).toBeVisible();

  await page.getByLabel("Fournisseur").selectOption("anthropic");
  await page.getByLabel("Libellé (facultatif)").fill("Clé e2e");
  await page.getByLabel("Clé ou token").fill(SECRET);
  await page.getByRole("button", { name: "Ajouter la connexion" }).click();

  await expect(page.getByText("••••WXYZ")).toBeVisible();
  expect(await page.content()).not.toContain(SECRET);

  await page.getByRole("button", { name: "Supprimer Anthropic" }).click();
  await expect(page.getByText("Aucune connexion pour le moment.")).toBeVisible();
});

test("a key with the wrong format is refused without being echoed", async ({ page }) => {
  await page.goto(SETTINGS);
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  await page.getByLabel("Fournisseur").selectOption("github");
  await page.getByLabel("Clé ou token").fill("definitely-not-a-github-token");
  await page.getByRole("button", { name: "Ajouter la connexion" }).click();

  await expect(page).toHaveURL(/error=invalid_secret_format$/);
  await expect(page.getByRole("alert").filter({ hasText: "format" })).toBeVisible();
  expect(await page.content()).not.toContain("definitely-not-a-github-token");
});

test("an unknown project shows a not found page", async ({ page }) => {
  await page.goto("/projects/00000000-0000-4000-8000-0000000000bb/settings");
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  await expect(page.getByText("404")).toBeVisible();
});
