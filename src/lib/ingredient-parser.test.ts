import { describe, it, expect } from "vitest";
import { parseIngredient } from "@/lib/ingredient-parser";

describe("parseIngredient", () => {
  it("parses quantity, unit, and name", () => {
    const p = parseIngredient("1 1/2 cups all-purpose flour");
    expect(p).toMatchObject({
      quantity: 1.5,
      quantityMax: null,
      unit: "cup",
      name: "all-purpose flour",
    });
  });

  it("parses ranges (2 to 3, 1-2)", () => {
    expect(parseIngredient("2 to 3 tablespoons olive oil")).toMatchObject({
      quantity: 2,
      quantityMax: 3,
      unit: "tablespoon",
      name: "olive oil",
    });
    expect(parseIngredient("1-2 cloves garlic, minced")).toMatchObject({
      quantity: 1,
      quantityMax: 2,
      note: "minced",
    });
  });

  it("parses a leading unicode fraction", () => {
    expect(parseIngredient("½ tsp baking soda")).toMatchObject({
      quantity: 0.5,
      unit: "teaspoon",
      name: "baking soda",
    });
  });

  it("parses a mixed unicode number", () => {
    expect(parseIngredient("1½ cups sugar")).toMatchObject({
      quantity: 1.5,
      unit: "cup",
      name: "sugar",
    });
  });

  it("parses a mixed number written with 'and' plus a gram parenthetical", () => {
    expect(parseIngredient("1 and 1/2 cups (300g) granulated sugar")).toMatchObject({
      quantity: 1.5,
      quantityMax: null,
      unit: "cup",
      name: "granulated sugar",
    });
  });

  it("parses '2 and 1/4 cups' style amounts", () => {
    expect(parseIngredient("2 and 1/4 cups whole milk")).toMatchObject({
      quantity: 2.25,
      unit: "cup",
      name: "whole milk",
    });
  });

  it("splits a trailing note on the first comma", () => {
    expect(parseIngredient("1 large egg, beaten")).toMatchObject({
      quantity: 1,
      unit: null,
      name: "large egg",
      note: "beaten",
    });
  });

  it("strips a leading measurement parenthetical", () => {
    expect(parseIngredient("4 ounces (115 grams) dried pasta")).toMatchObject({
      quantity: 4,
      unit: "ounce",
      name: "dried pasta",
    });
  });

  it("accepts single-letter t/T shorthand case-sensitively", () => {
    expect(parseIngredient("1 t vanilla")).toMatchObject({
      quantity: 1,
      unit: "teaspoon",
      name: "vanilla",
    });
    expect(parseIngredient("2 T olive oil")).toMatchObject({
      quantity: 2,
      unit: "tablespoon",
      name: "olive oil",
    });
    // Words starting with t must not be mistaken for the unit.
    expect(parseIngredient("2 tomatoes, diced")).toMatchObject({
      quantity: 2,
      unit: null,
      name: "tomatoes",
    });
  });

  it("handles weight units", () => {
    expect(parseIngredient("3 lbs boneless chicken thighs")).toMatchObject({
      quantity: 3,
      unit: "pound",
      name: "boneless chicken thighs",
    });
  });

  it("leaves unquantified ingredients as name-only", () => {
    expect(parseIngredient("Salt and pepper to taste")).toMatchObject({
      quantity: null,
      unit: null,
      name: "Salt and pepper to taste",
    });
  });

  it("always preserves the raw text", () => {
    const raw = "1/4 cup packed brown sugar";
    expect(parseIngredient(raw).raw).toBe(raw);
  });
});

describe("parseIngredient: added amounts", () => {
  it.each([
    "1 cup plus 2 tablespoons flour",
    "1 cup + 2 tbsp flour",
    "1 cup and 2 tablespoons flour",
    "1 cup flour, plus 2 tablespoons",
  ])("reads %s", (raw) => {
    expect(parseIngredient(raw)).toMatchObject({
      quantity: 1,
      unit: "cup",
      plus: [{ quantity: 2, quantityMax: null, unit: "tablespoon" }],
      name: "flour",
    });
  });

  it("leaves extras for dusting in the note", () => {
    expect(parseIngredient("1 cup flour, plus more for dusting")).toMatchObject({
      plus: [],
      note: "plus more for dusting",
    });
  });
});

describe("parseIngredient: the recipe's own equivalents", () => {
  const equivalents = (raw: string) =>
    parseIngredient(raw).alternates.map((m) => [m.quantity, m.unit]);

  it.each([
    ["1 cup (125g) flour", [[125, "gram"]]],
    ["1 cup / 125 g flour", [[125, "gram"]]],
    ["1 cup flour (about 125 grams)", [[125, "gram"]]],
    ["1 cup flour, 125 g", [[125, "gram"]]],
    ["125g (1 cup) flour", [[1, "cup"]]],
    ["1 cup (4 1/2 oz/125 g) flour", [[4.5, "ounce"], [125, "gram"]]],
    ["8 cups (1,000 g) flour", [[1000, "gram"]]],
  ])("reads %s", (raw, expected) => {
    expect(equivalents(raw)).toEqual(expected);
    expect(parseIngredient(raw).name).toBe("flour");
  });

  it("keeps other words from the parenthetical out of the way of the amount", () => {
    expect(parseIngredient("2 cups flour (250 g), sifted")).toMatchObject({
      name: "flour",
      note: "sifted",
    });
  });

  it("covers the whole amount when only one part has an equivalent", () => {
    expect(equivalents("1 cup (120g) plus 2 tablespoons flour")).toEqual([[135, "gram"]]);
    expect(equivalents("1 cup plus 2 tablespoons (140g) flour")).toEqual([[140, "gram"]]);
  });

  it("ignores item sizes, extras, and impossible weights", () => {
    expect(equivalents("4 chicken breasts (6 oz each)")).toEqual([]);
    expect(equivalents("1 cup flour (plus 30g for dusting)")).toEqual([]);
    expect(equivalents("1 teaspoon salt (500 g)")).toEqual([]);
  });

  it("keeps the size of a counted item", () => {
    expect(parseIngredient("1 (14.5 oz) can tomatoes").name).toBe("(14.5 oz) can tomatoes");
  });
});

describe("parseIngredient: substitutes", () => {
  it("separates a substitute from the ingredient", () => {
    const p = parseIngredient("1 12 oz can of evaporated milk (or 1.5 cups whole milk)");
    expect(p).toMatchObject({ quantity: 1, unit: null, name: "12 oz can of evaporated milk" });
    expect(p.substitute).toMatchObject({
      lead: "or",
      parenthesized: true,
      ingredient: { quantity: 1.5, unit: "cup", name: "whole milk" },
    });
  });
  it("keeps the note that follows", () => {
    expect(parseIngredient("1 cup buttermilk (or 1 cup 2% milk), at room temperature")).toMatchObject({
      name: "buttermilk",
      note: "at room temperature",
      substitute: { ingredient: { name: "2% milk" } },
    });
  });
  it.each([
    "1 pie crust (or 9-inch tart shell)",
    "1 cup cream (or 14 oz can coconut milk)",
    "1 cup buttermilk (or 1 cup milk plus 1 tablespoon vinegar and 2 lemons)",
    "1 cup butter or margarine",
    "1 cup or 2 tablespoons sugar",
  ])("leaves %s as written", (raw) => {
    const p = parseIngredient(raw);
    expect(p.substitute).toBeNull();
    expect(raw).toContain(p.name);
  });
  it("treats another measure of the same thing as an equivalent", () => {
    expect(parseIngredient("2 cups flour or 250 g")).toMatchObject({
      name: "flour",
      substitute: null,
      alternates: [{ quantity: 250, unit: "gram" }],
    });
    expect(parseIngredient("1 cup (or 125 g) flour")).toMatchObject({
      name: "flour",
      substitute: null,
      alternates: [{ quantity: 125, unit: "gram" }],
    });
  });
});
