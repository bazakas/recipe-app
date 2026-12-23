import { describe, it, expect } from "vitest";
import type { DisplayIngredient, UnitMode } from "@/lib/ingredient-display";
import { parseIngredient, type ParsedIngredient } from "@/lib/ingredient-parser";
import { formatStepIngredient, matchStepIngredients } from "@/lib/step-ingredients";

function attach(p: ParsedIngredient, gramsPerCup: number | null): DisplayIngredient {
  return {
    ...p,
    conversion: { gramsPerCup, matchedName: null, matchSource: null, matchScore: null },
    substitute: p.substitute && {
      ...p.substitute,
      ingredient: attach(p.substitute.ingredient, gramsPerCup),
    },
  };
}

/** What shows under each step. */
function under(
  lines: string[],
  steps: string[],
  { factor = 1, mode = "volume" as UnitMode, gpc = 200 as number | null } = {},
): string[][] {
  const ingredients = lines.map((l) => attach(parseIngredient(l), gpc));
  return matchStepIngredients(steps, ingredients).map((step) =>
    step.map((s) => formatStepIngredient(s, ingredients, factor, mode)),
  );
}
const one = (lines: string[], step: string, opts = {}) => under(lines, [step], opts)[0];

describe("finding ingredients", () => {
  it("lists what a step uses, in the order it's named", () => {
    expect(
      one(
        ["2 cups all-purpose flour", "1/2 teaspoon kosher salt", "1 tsp baking powder"],
        "Whisk the flour, baking powder and salt.",
      ),
    ).toEqual(["2 cups all-purpose flour", "1 teaspoon baking powder", "½ teaspoon kosher salt"]);
  });
  it("tells similar ingredients apart", () => {
    const sugars = ["1 cup sugar", "1/2 cup light brown sugar"];
    expect(one(sugars, "Add the brown sugar.")).toEqual(["½ cup light brown sugar"]);
    expect(one(sugars, "Add the sugar.")).toEqual(["1 cup sugar"]);
    expect(one(["8 oz cream cheese", "1 cup heavy cream"], "Beat the cream cheese.")).toHaveLength(1);
    expect(one(["1 lemon", "2 tbsp lemon juice"], "Add the lemon juice.")).toEqual([
      "2 tablespoons lemon juice",
    ]);
    expect(one(["2 eggs", "1 egg yolk"], "Whisk in the egg yolk.")).toEqual(["1 egg yolk"]);
  });
  it("shows nothing when a name could mean two ingredients", () => {
    expect(one(["1 cup bread flour", "1 cup rye flour"], "Add the flour.")).toEqual([]);
    expect(one(["1 cup sugar", "2 cups sugar"], "Add the sugar.")).toEqual([]);
  });
  it("doesn't mistake one ingredient for another", () => {
    expect(one(["1 cup sugar"], "Dust with powdered sugar.")).toEqual([]);
    expect(one(["1 lb chicken thighs"], "Pour in the chicken broth.")).toEqual([]);
    expect(one(["1 red bell pepper"], "Season with salt and pepper.")).toEqual([]);
    expect(one(["2 eggs"], "Beat the egg whites.")).toEqual([]);
  });
  it("accepts shortened names", () => {
    expect(one(["1 tsp vanilla extract"], "Stir in the vanilla.")).toHaveLength(1);
    expect(one(["2 lbs boneless chicken thighs"], "Brown the chicken.")).toHaveLength(1);
    expect(one(["1 cup grated Parmesan cheese"], "Top with the Parmesan.")).toHaveLength(1);
    expect(one(["3 cloves garlic, minced"], "Add the garlic.")).toEqual(["3 cloves garlic"]);
  });
  it("ignores names used for something else", () => {
    expect(one(["1/2 cup butter"], "Butter a 9-inch pan.")).toEqual([]);
    expect(one(["1/2 cup butter", "2 cups flour"], "Butter and flour two pans.")).toEqual([]);
    expect(one(["1/2 cup water"], "Bring a large pot of water to a boil.")).toEqual([]);
    expect(one(["1/2 cup water"], "Reserve some pasta water.")).toEqual([]);
    expect(one(["1/2 cup butter"], "Scrape down the butter mixture.")).toEqual([]);
    expect(one(["1 cup half-and-half"], "Cut the chicken in half.")).toEqual([]);
    expect(one(["1 cup milk", "2 eggs"], "Mix everything except the milk with the eggs.")).toEqual([
      "2 eggs",
    ]);
  });
  it("reads names with alternatives, asides and odd commas", () => {
    expect(one(["1/2 cup dark or light brown sugar"], "Add the brown sugar.")).toHaveLength(1);
    expect(one(["1/2 cup dark or light brown sugar"], "Cook until dark.")).toEqual([]);
    expect(one(["1 cup chicken or vegetable stock"], "Add the stock.")).toHaveLength(1);
    expect(one(["2 lbs chicken breasts (if big, halve them)"], "Season the chicken.", { gpc: null })).toEqual(
      ["2 lbs chicken breasts"],
    );
    expect(one(["1 tsp peeled, grated fresh ginger"], "Add the ginger.")).toEqual([
      "1 teaspoon peeled, grated fresh ginger",
    ]);
    expect(one(["2 cups water 75°F to 80°F"], "Rest at 70°F.")).toEqual([]);
  });
  it("tells onions and green onions apart", () => {
    const lines = ["1 yellow onion", "2 green onions"];
    expect(one(lines, "Cook the onion.")).toEqual(["1 yellow onion"]);
    expect(one(lines, "Top with green onions.")).toEqual(["2 green onions"]);
  });
  it("lists both when a step says both", () => {
    const lines = ["1 cup granulated sugar", "1/2 cup brown sugar"];
    expect(one(lines, "Beat in both sugars.")).toHaveLength(2);
    expect(one(lines, "Beat in the sugar.")).toEqual([]);
  });
  it("respects instructions not to add something yet", () => {
    expect(
      under(["1 cup chocolate chips"], ["Do NOT add the chocolate chips.", "Fold in the chocolate chips."]),
    ).toEqual([[], ["1 cup chocolate chips"]]);
  });
  it("skips ingredients without an amount", () => {
    expect(one(["Salt to taste"], "Add the salt.")).toEqual([]);
  });
});

describe("amounts used across steps", () => {
  it("shows the full amount once", () => {
    expect(under(["2 cups flour"], ["Add the flour.", "Stir until the flour disappears."])).toEqual([
      ["2 cups flour"],
      [],
    ]);
  });
  it("splits portions and works out what remains", () => {
    expect(
      under(["1 cup sugar, divided"], ["Add 1/4 cup of the sugar.", "Add the remaining sugar."]),
    ).toEqual([["¼ cup sugar"], ["remaining ¾ cup sugar"]]);
    expect(under(["1 cup butter"], ["Melt half of the butter.", "Add the rest of the butter."])).toEqual(
      [["½ cup butter"], ["remaining ½ cup butter"]],
    );
    expect(under(["4 eggs"], ["Beat in 2 eggs.", "Add the remaining eggs."])).toEqual([
      ["2 eggs"],
      ["remaining 2 eggs"],
    ]);
    expect(under(["1 cup sugar"], ["Add all but 1/4 cup of the sugar."])).toEqual([["¾ cup sugar"]]);
  });
  it("adds up an ingredient used twice in one step", () => {
    expect(
      one(["2 tbsp oil, divided"], "Drizzle with 1 tablespoon of the oil. Heat remaining oil."),
    ).toEqual(["2 tablespoons oil"]);
    expect(one(["2 lemons"], "Squeeze juice from 1 1/2 lemons.")).toEqual(["1 ½ lemons"]);
  });
  it("gives no amount for the rest when the earlier portion isn't clear", () => {
    expect(under(["1 cup sugar"], ["Add the sugar.", "Add the remaining sugar."])).toEqual([
      ["some of the 1 cup sugar"],
      ["remaining sugar"],
    ]);
  });
  it("says a divided ingredient is only partly used", () => {
    const lines = ["1 cup sugar, divided"];
    expect(under(lines, ["Whisk eggs and sugar.", "Sprinkle with sugar."])).toEqual([
      ["some of the 1 cup sugar"],
      ["some of the 1 cup sugar"],
    ]);
    expect(under(lines, ["Mix sugar in, then top with sugar."])).toEqual([["1 cup sugar"]]);
  });
  it("leaves greasing the pan out when the ingredient is used later", () => {
    expect(under(["1/2 cup butter"], ["Grease a pan with butter.", "Melt the butter."])).toEqual([
      [],
      ["½ cup butter"],
    ]);
  });
  it("ignores an amount larger than the recipe has", () => {
    expect(one(["1/2 cup water"], "Add 6 cups water to a pot.")).toEqual([]);
  });
});

describe("scaling and units", () => {
  it("follows the scale and unit buttons", () => {
    const lines = ["1 cup sugar"];
    expect(one(lines, "Add the sugar.", { factor: 2 })).toEqual(["2 cups sugar"]);
    expect(one(lines, "Add the sugar.", { mode: "grams" })).toEqual(["200 g sugar"]);
    expect(one(lines, "Add 1/4 cup sugar.", { factor: 2, mode: "grams" })).toEqual(["100 g sugar"]);
  });
  it("uses the recipe's own weight for a portion", () => {
    const lines = ["1 cup (120g) flour"];
    expect(one(lines, "Add 1/2 cup of the flour.", { mode: "grams" })).toEqual(["60 g flour"]);
    expect(one(lines, "Add 60 g of the flour.", { mode: "volume" })).toEqual(["½ cup flour"]);
  });
  it("reads T as tablespoons and t as teaspoons", () => {
    expect(one(["4 T butter"], "Melt 2 T butter.")).toEqual(["2 tablespoons butter"]);
  });
});
