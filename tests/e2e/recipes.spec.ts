import { expect, test } from "@playwright/test";
import { addRecipe, openFirstBook, signUp, visit } from "./helpers";

test("add a recipe, scale it, convert it, edit it and delete it", async ({ page }) => {
  await signUp(page);
  const book = await openFirstBook(page);
  await addRecipe(page, book, {
    title: "Shortbread",
    servings: "8",
    ingredients: "2 cups all-purpose flour\n1/2 cup sugar\n1 cup butter\nPinch of salt",
    instructions: "Cream the butter with the sugar.\nAdd the flour.\nBake at 325°F.",
    notes: "Chill first",
  });

  const ingredient = (name: string) => page.getByRole("listitem").filter({ hasText: name }).first();
  await expect(ingredient("all-purpose flour")).toContainText("2 cups");
  await expect(page.getByText("Chill first")).toBeVisible();

  await page.getByRole("button", { name: "Grams" }).click();
  await expect(ingredient("all-purpose flour")).toContainText("240 g");
  await page.getByRole("button", { name: "2×", exact: true }).click();
  await expect(ingredient("all-purpose flour")).toContainText("480 g");
  await expect(page.getByText("Serves ~16").first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Amounts for step 2" })).toContainText("480 g");
  await page.getByLabel("Custom scale factor").fill("0.25");
  await expect(ingredient("all-purpose flour")).toContainText("60 g");
  await expect(page.getByText("Bake at 325°F.")).toBeVisible(); // temperatures never scale

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Title").fill("Scottish shortbread");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Scottish shortbread" })).toBeVisible();

  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete recipe" }).click();
  await expect(page).toHaveURL(book);
  await expect(page.getByText("0 recipes")).toBeVisible();
});

test("set a weight the chart doesn't have", async ({ page }) => {
  await signUp(page);
  await addRecipe(page, await openFirstBook(page), { title: "Dust", ingredients: "2 cups hibiscus powder" });
  await page.getByRole("button", { name: "Grams" }).click();
  await page.getByRole("button", { name: "+ set weight" }).click();
  await page.getByPlaceholder("grams per cup").fill("70");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("140 g").first()).toBeVisible();
  await visit(page, "/settings/weights");
  await expect(page.getByText("70 g / cup", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No custom weights yet.")).toBeVisible();
});

test("search, tag and move recipes", async ({ page }) => {
  await signUp(page);
  const book = await openFirstBook(page);
  await addRecipe(page, book, { title: "Tomato soup", ingredients: "4 tomatoes", tags: "dinner" });
  await addRecipe(page, book, { title: "Apple pie", ingredients: "3 apples", tags: "dessert" });

  await visit(page, book);
  await page.getByRole("link", { name: "dessert", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Apple pie" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tomato soup" })).toBeHidden();

  await visit(page, "/search?q=tomato");
  await expect(page.getByText("Tomato soup")).toBeVisible();
  await expect(page.getByText("Apple pie")).toBeHidden();

  await visit(page, book);
  await page.getByRole("button", { name: /My Recipes/ }).click();
  await page.getByPlaceholder("New book name").fill("Desserts");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Desserts" })).toBeVisible();

  await visit(page, book);
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Select Apple pie" }).click();
  await page.getByRole("button", { name: "Move" }).click();
  await page.getByRole("button", { name: "Desserts" }).click();
  await page.getByRole("button", { name: "Move", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Apple pie" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Tomato soup" })).toBeVisible();
});

test("shows what people type as text, never as code", async ({ page }) => {
  let ran = false;
  page.on("dialog", (dialog) => {
    ran = true;
    dialog.dismiss();
  });
  await signUp(page);
  const attack = "<img src=x onerror=alert(1)>";
  await addRecipe(page, await openFirstBook(page), {
    title: `Cake ${attack}`,
    ingredients: `1 cup ${attack}`,
    instructions: `Mix ${attack}`,
    notes: attack,
  });
  await expect(page.getByText(`Mix ${attack}`)).toBeVisible();
  expect(ran).toBe(false);
});

test("a recipe that isn't there gives a not-found page", async ({ page }) => {
  await signUp(page);
  for (const path of ["/recipes/nope", "/books/nope"]) {
    await page.goto(path);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  }
});
