import { expect, test } from "@playwright/test";
import { addRecipe, fillSignUp, openFirstBook, signUp, visit } from "./helpers";

test("invite someone new, who joins, adds a recipe and is removed", async ({ page, browser }) => {
  await signUp(page, "Olive");
  const book = await openFirstBook(page);
  const recipe = await addRecipe(page, book, { title: "Family stew", ingredients: "1 lb beef" });

  await visit(page, `${book}/share`);
  await page.getByRole("button", { name: "+ Create invite link" }).click();
  const link = await page.locator('input[readonly][value*="/join/"]').inputValue();

  const guest = await (await browser.newContext()).newPage();
  await visit(guest, link);
  await expect(guest.getByRole("heading", { name: "Join “My Recipes”" })).toBeVisible();
  await guest.getByRole("link", { name: /account|sign up/i }).first().click();
  await expect(guest).toHaveURL(/\/signup/);
  await fillSignUp(guest, "Gus", `gus-${Date.now()}@example.com`);
  await guest.getByRole("button", { name: "Join book" }).click();
  await expect(guest).toHaveURL(new RegExp(`${book}$`));
  await expect(guest.getByRole("heading", { name: "Family stew" })).toBeVisible();
  await addRecipe(guest, book, { title: "Gus's salad", ingredients: "1 lettuce" });

  await visit(page, `${book}/share`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Gus", { exact: true })).toBeHidden();

  await guest.goto(recipe);
  await expect(guest.getByText("This page could not be found.")).toBeVisible();
  await visit(page, book); // what they added stays
  await expect(page.getByRole("heading", { name: "Gus's salad" })).toBeVisible();
});

test("a made-up invite says so", async ({ page }) => {
  await visit(page, "/join/nonsense");
  await expect(page.getByRole("heading", { name: "Invite not valid" })).toBeVisible();
});
