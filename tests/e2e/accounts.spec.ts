import { expect, test } from "@playwright/test";
import { PASSWORD, signIn, signUp, visit } from "./helpers";

test("sign up, sign out and back in", async ({ page }) => {
  const { email } = await signUp(page);
  await expect(page.getByRole("link", { name: "My Recipes", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await signIn(page, email, "wrong password");
  await expect(page.getByText("don't match")).toBeVisible();
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Your recipe books" })).toBeVisible();
});

test("signing in returns to the page that asked for it, and never to another site", async ({ page, context }) => {
  const { email } = await signUp(page);
  await context.clearCookies();
  await visit(page, "/settings/weights");
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  await signIn(page, email);
  await expect(page).toHaveURL("/settings/weights");

  await context.clearCookies();
  await visit(page, "/login?callbackUrl=https://example.com/steal");
  await signIn(page, email);
  await expect(page).toHaveURL("/steal");
});

test("change the name and password", async ({ page, context }) => {
  const { email } = await signUp(page);
  await visit(page, "/settings/account");
  await page.getByLabel("Display name").fill("Samantha");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  const change = async (current: string, next: string, again = next) => {
    await page.getByLabel("Current password").fill(current);
    await page.getByLabel("New password", { exact: false }).first().fill(next);
    await page.getByLabel("Confirm new password").fill(again);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  await change(PASSWORD, "another password", "a typo here");
  await expect(page.getByText("The new passwords don't match.")).toBeVisible();
  await change("not this", "another password");
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  await change(PASSWORD, "another password");
  await expect(page.getByText("Password updated.")).toBeVisible();

  await context.clearCookies();
  await visit(page, "/login");
  await signIn(page, email, "another password");
  await expect(page.getByRole("heading", { name: "Your recipe books" })).toBeVisible();
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByText("Samantha")).toBeVisible();
});

test("the phone app's sign-in page only works from the app", async ({ page }) => {
  await signUp(page);
  await visit(page, "/app-sign-in?challenge=nonsense");
  await expect(page.getByText("This page only works from the app.")).toBeVisible();

});
