import { describe, expect, it } from "vitest";
import {
  addCustomWeight,
  addManualRecipe,
  createBook,
  deleteBook,
  deleteRecipes,
  moveRecipes,
  renameBook,
  tagRecipes,
  updateRecipe,
} from "@/lib/actions";
import { getBookWithRecipes, getRecipeForUser, getUserBooks, getUserTags, searchAllBooks } from "@/lib/data";
import { formatAmount, needsWeight } from "@/lib/ingredient-display";
import { prisma } from "@/lib/prisma";
import { makeBook, makeRecipe, makeUser, signInAs } from "./helpers";

async function ownBook() {
  const user = await makeUser();
  signInAs(user);
  const res = await createBook("Mine");
  if (!res.ok) throw new Error(res.error);
  return { user, book: { id: res.bookId } };
}

const form = {
  title: "Pancakes",
  servings: "4",
  prepTime: "10 min",
  ingredients: "1 cup flour\n\n  2 eggs  \r\n1 cup milk",
  instructions: "Whisk.\n\nFry.",
  notes: "Best hot",
  tags: "Breakfast, quick, breakfast",
};

async function add(bookId: string, changes: Partial<typeof form> & { imageUrl?: string } = {}) {
  const res = await addManualRecipe(bookId, { ...form, ...changes });
  if (!res.ok) throw new Error(res.error);
  return (await getRecipeForUser(res.recipeId))!;
}

describe("adding a recipe by hand", () => {
  it("saves what was typed, without blank lines", async () => {
    const { book, user } = await ownBook();
    const recipe = await add(book.id);
    expect(recipe).toMatchObject({
      title: "Pancakes",
      servings: 4,
      servingsText: "4",
      prepTime: "10 min",
      cookTime: null,
      instructions: ["Whisk.", "Fry."],
      ingredientLines: ["1 cup flour", "2 eggs", "1 cup milk"],
      notes: "Best hot",
      tags: ["breakfast", "quick"],
      modified: false,
      sourceUrl: null,
      addedBy: { email: user.email },
    });
  });

  it.each([
    ["no title", { title: "  " }],
    ["no ingredients", { ingredients: " \n " }],
    ["a title that's too long", { title: "x".repeat(201) }],
  ])("refuses %s", async (_, changes) => {
    const { book } = await ownBook();
    expect((await addManualRecipe(book.id, { ...form, ...changes })).ok).toBe(false);
    expect((await getBookWithRecipes(book.id))!.recipeCount).toBe(0);
  });

  it("drops an image link that isn't a web address", async () => {
    const { book } = await ownBook();
    expect((await add(book.id, { imageUrl: "javascript:alert(1)" })).imageUrl).toBeNull();
    expect((await add(book.id, { imageUrl: "https://example.com/a.jpg" })).imageUrl).toBe(
      "https://example.com/a.jpg",
    );
  });
});

describe("editing a recipe", () => {
  const toForm = (r: Awaited<ReturnType<typeof add>>) => ({
    title: r.title,
    servings: r.servingsText ?? "",
    prepTime: r.prepTime ?? "",
    ingredients: r.ingredientLines.join("\n"),
    instructions: r.instructions.join("\n"),
    notes: r.notes ?? "",
    tags: r.tags.join(", "),
  });

  it("saving without changes changes nothing", async () => {
    const { book } = await ownBook();
    const recipe = await add(book.id);
    await updateRecipe(recipe.id, toForm(recipe));
    const after = (await getRecipeForUser(recipe.id))!;
    const ids = (r: typeof after) => ({ ...r, ingredients: r.ingredients.map((i) => ({ ...i, id: null })) });
    expect(ids(after)).toEqual(ids(recipe));
  });

  it("marks it modified, but not for a change of tags", async () => {
    const { book } = await ownBook();
    const recipe = await add(book.id);
    await updateRecipe(recipe.id, { ...toForm(recipe), tags: "dinner" });
    expect(await getRecipeForUser(recipe.id)).toMatchObject({ modified: false, tags: ["dinner"] });
    await updateRecipe(recipe.id, { ...toForm(recipe), ingredients: "2 cups flour" });
    expect(await getRecipeForUser(recipe.id)).toMatchObject({
      modified: true,
      ingredientLines: ["2 cups flour"],
    });
    // Changing it back doesn't undo that.
    await updateRecipe(recipe.id, toForm(recipe));
    expect((await getRecipeForUser(recipe.id))!.modified).toBe(true);
  });

  it("keeps the recipe as it was when the form is refused", async () => {
    const { book } = await ownBook();
    const recipe = await add(book.id);
    expect((await updateRecipe(recipe.id, { ...toForm(recipe), ingredients: "" })).ok).toBe(false);
    expect(await getRecipeForUser(recipe.id)).toEqual(recipe);
  });
});

describe("books", () => {
  it("list their recipes alphabetically, ignoring case, with numbers in order", async () => {
    const { book } = await ownBook();
    for (const title of ["10 minute eggs", "banana", "Apple", "2 minute eggs"]) await makeRecipe(book, { title });
    expect((await getBookWithRecipes(book.id))!.recipes.map((r) => r.title)).toEqual([
      "2 minute eggs",
      "10 minute eggs",
      "Apple",
      "banana",
    ]);
  });

  it("filter by search and tag together, and still count everything", async () => {
    const { book } = await ownBook();
    await makeRecipe(book, { title: "Soup", tags: ["dinner"], ingredients: ["1 cup carrots"] });
    await makeRecipe(book, { title: "Cake", tags: ["dessert"], ingredients: ["2 carrots"] });
    const found = await getBookWithRecipes(book.id, { query: "carrot", tag: "dessert" });
    expect(found).toMatchObject({ recipeCount: 2, tags: ["dessert", "dinner"] });
    expect(found!.recipes.map((r) => r.title)).toEqual(["Cake"]);
  });

  it("show the first recipe photo until a cover is chosen", async () => {
    const { book } = await ownBook();
    await makeRecipe(book, { imageUrl: null });
    await makeRecipe(book, { imageUrl: "https://example.com/first.jpg" });
    await makeRecipe(book, { imageUrl: "https://example.com/second.jpg" });
    expect((await getUserBooks())[0]).toMatchObject({
      coverImage: null,
      fallbackImage: "https://example.com/first.jpg",
      recipeCount: 3,
      memberCount: 1,
    });
  });

  it("take their recipes with them when deleted", async () => {
    const { book } = await ownBook();
    const recipe = await makeRecipe(book);
    await deleteBook(book.id);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).toBeNull();
    expect(await prisma.ingredient.count({ where: { recipeId: recipe.id } })).toBe(0);
  });

  it.fails("KNOWN BUG: renaming has the same length limit as creating", async () => {
    const { book } = await ownBook();
    const long = "x".repeat(81);
    expect((await createBook(long)).ok).toBe(false);
    expect((await renameBook(book.id, long)).ok).toBe(false);
  });
});

describe("several recipes at once", () => {
  it("adds tags to the ones they have", async () => {
    const { book } = await ownBook();
    const [a, b] = [await makeRecipe(book, { tags: ["dinner"] }), await makeRecipe(book)];
    expect(await tagRecipes([a.id, b.id], "Dinner, #easy")).toEqual({ ok: true, count: 2 });
    expect((await getRecipeForUser(a.id))!.tags).toEqual(["dinner", "easy"]);
    expect(await getUserTags()).toEqual(["dinner", "easy"]);
  });

  it("moves and deletes them", async () => {
    const { book } = await ownBook();
    const other = await createBook("Other");
    if (!other.ok) throw new Error(other.error);
    const ids = [(await makeRecipe(book)).id, (await makeRecipe(book)).id];
    expect(await moveRecipes(ids, other.bookId)).toEqual({ ok: true, count: 2 });
    expect((await getBookWithRecipes(book.id))!.recipeCount).toBe(0);
    expect(await deleteRecipes(ids)).toEqual({ ok: true, count: 2 });
    expect((await getBookWithRecipes(other.bookId))!.recipeCount).toBe(0);
  });
});

it("searches every book the person is in, title matches first", async () => {
  const { book, member } = await makeBook("Family");
  await makeRecipe(book, { title: "Apple pie", ingredients: ["1 tsp cinnamon"] });
  await makeRecipe(book, { title: "Cinnamon rolls" });
  signInAs(member);
  expect((await searchAllBooks("cinnamon")).map((r) => [r.title, r.book.name])).toEqual([
    ["Cinnamon rolls", "Family"],
    ["Apple pie", "Family"],
  ]);
});

describe("weights", () => {
  const grams = async (id: string) =>
    (await getRecipeForUser(id))!.ingredients.map((i) => formatAmount(i, 1, "grams"));

  it("come from the chart, unless the person has their own", async () => {
    const { book } = await ownBook();
    const { id } = await add(book.id, { ingredients: "1 cup all-purpose flour\n1 cup matcha" });
    expect(await grams(id)).toEqual(["120 g", "1 cup"]);
    await addCustomWeight("matcha", 90);
    await addCustomWeight("all-purpose flour", 130);
    expect(await grams(id)).toEqual(["130 g", "90 g"]);
    await addCustomWeight("matcha", 95); // replaces the first
    expect(await grams(id)).toEqual(["130 g", "95 g"]);
  });

  it("belong to the person looking, not whoever added the recipe", async () => {
    const { book, owner, member } = await makeBook();
    const { id } = await makeRecipe(book, { ingredients: ["1 cup matcha"] });
    signInAs(owner);
    await addCustomWeight("matcha", 90);
    signInAs(member);
    expect(await grams(id)).toEqual(["1 cup"]);
  });

  it.each([0, -1, NaN, Infinity])("can't be %s", async (value) => {
    await ownBook();
    expect((await addCustomWeight("matcha", value)).ok).toBe(false);
  });

  const setWeightWorks = async (line: string) => {
    const { book } = await ownBook();
    const recipe = await add(book.id, { ingredients: line });
    const [ing] = recipe.ingredients;
    expect(needsWeight(ing, "grams")).toBe(true);
    // What the "set weight" button sends.
    await addCustomWeight(ing.name ?? ing.raw, 100);
    expect(await grams(recipe.id)).toEqual(["100 g"]);
  };

  it.each(["1 cup hibiscus powder", "1 cup cooked freekeh", "1 cup cassava flour, sifted"])(
    "set from the recipe are used: %s",
    setWeightWorks,
  );
  it.fails.each(["1 cup cassava flour or tigernut flour", "1 cup cassava flour for dusting"])(
    "KNOWN BUG: set from the recipe are used: %s",
    setWeightWorks,
  );

  it.fails("KNOWN BUG: a person's own weight for yeast is used", async () => {
    const { book } = await ownBook();
    await addCustomWeight("instant yeast", 192);
    const { id } = await add(book.id, { ingredients: "1 tablespoon instant yeast" });
    expect(await grams(id)).toEqual(["12 g"]);
  });
});
