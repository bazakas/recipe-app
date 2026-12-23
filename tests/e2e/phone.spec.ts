import { expect, test } from "@playwright/test";
import { addRecipe, openFirstBook, signUp, visit } from "./helpers";

test("pages fit a phone without sideways scrolling", async ({ page }) => {
  await signUp(page);
  const book = await openFirstBook(page);
  const recipe = await addRecipe(page, book, {
    title: "A recipe with quite a long name for a small screen",
    ingredients: "1 1/2 cups all-purpose flour, sifted\n2 tablespoons sugar",
    instructions: "Mix the flour and the sugar.",
  });
  for (const path of ["/", book, `${book}/new`, `${book}/share`, recipe, "/settings/account", "/settings/weights"]) {
    await visit(page, path);
    await expect(page.locator("h1").first()).toBeVisible();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, path).toBeLessThanOrEqual(0);
  }
});
