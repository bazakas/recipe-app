import { expect, type Page } from "@playwright/test";

export const PASSWORD = "a good password";
let count = 0;

/** Sign up a new person through the form. They land on their books. */
export async function signUp(page: Page, name = "Sam") {
  const email = `${name.toLowerCase()}-${Date.now()}-${process.pid}-${++count}@example.com`;
  await visit(page, "/signup");
  await fillSignUp(page, name, email);
  await expect(page.getByRole("heading", { name: "Your recipe books" })).toBeVisible();
  return { name, email };
}

export async function fillSignUp(page: Page, name: string, email: string) {
  await page.getByLabel("Name (optional)").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Open the book everyone starts with. Returns its address. */
export async function openFirstBook(page: Page) {
  await visit(page, "/");
  await page.getByRole("link", { name: "My Recipes", exact: true }).click();
  await page.waitForURL(/\/books\/\w+$/);
  return new URL(page.url()).pathname;
}

export type Recipe = { title: string; ingredients: string; instructions?: string; servings?: string; tags?: string; notes?: string };

/** Open a page and wait until the hidden copy it streams in with is gone. */
export async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}

/** Type a recipe into the form and save it. Ends on the recipe's page. */
export async function addRecipe(page: Page, book: string, recipe: Recipe) {
  await visit(page, `${book}/new`);
  await page.getByLabel("Title").fill(recipe.title);
  await page.getByLabel("Ingredients").fill(recipe.ingredients);
  await page.getByLabel("Instructions").fill(recipe.instructions ?? "Mix.");
  if (recipe.servings) await page.getByLabel("Servings").fill(recipe.servings);
  if (recipe.tags) await page.getByLabel("Tags, separated by commas").fill(recipe.tags);
  if (recipe.notes) await page.getByLabel("Notes (optional)").fill(recipe.notes);
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("heading", { level: 1, name: recipe.title })).toBeVisible();
  await page.waitForURL(/\/recipes\/\w+$/);
  return new URL(page.url()).pathname;
}
