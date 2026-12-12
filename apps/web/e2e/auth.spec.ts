import { expect, type Page, test } from "@playwright/test";

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  await expect(page).toHaveURL(/\/projects$/);
}

test("the home page is public", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ground Control" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("a protected page redirects to the login page when signed out", async ({ page }) => {
  await page.goto("/chat");
  await expect(page).toHaveURL(/\/login\?next=%2Fchat$/);
  await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
});

test("the GitHub button redirects to the Supabase GitHub authorization URL", async ({ page }) => {
  await page.goto("/login");
  const authorize = page.waitForRequest((request) =>
    request.url().startsWith("http://127.0.0.1:54329/auth/v1/authorize"),
  );
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  const url = new URL((await authorize).url());
  expect(url.searchParams.get("provider")).toBe("github");
  expect(url.searchParams.get("code_challenge_method")).toBe("s256");
  expect(new URL(url.searchParams.get("redirect_to") ?? "").pathname).toBe("/auth/callback");
});

test("signing in with GitHub opens the app, then signing out closes it", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Projets" })).toBeVisible();
  await expect(page.getByText("octocat", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Chat" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole("heading", { name: "Chat" })).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects$/);
});

test("signing in brings the user back to the page they asked for", async ({ page }) => {
  await page.goto("/chat");
  await page.getByRole("button", { name: "Se connecter avec GitHub" }).click();
  await expect(page).toHaveURL(/\/chat$/);
});

test("a signed-in user visiting the login page goes to the app", async ({ page }) => {
  await signIn(page);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/projects$/);
});

test("a callback without code shows an error", async ({ page }) => {
  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/\/login\?error=missing_code$/);
  await expect(page.getByRole("alert").filter({ hasText: "interrompue" })).toBeVisible();
});
