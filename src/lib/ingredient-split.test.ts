import { describe, it, expect } from "vitest";
import { splitIngredientLine } from "@/lib/ingredient-split";

describe("splitIngredientLine", () => {
  it("splits extras with an amount each, keeping their notes", () => {
    expect(
      splitIngredientLine(
        "2 teaspoons ground cinnamon (plus 1/2 teaspoon each ginger, cardamom and or nutmeg (use a mix of spices you like) (optional) )",
      ),
    ).toEqual([
      "2 teaspoons ground cinnamon",
      "1/2 teaspoon ground ginger, use a mix of spices you like, optional",
      "1/2 teaspoon cardamom, use a mix of spices you like, optional",
      "1/2 teaspoon nutmeg, use a mix of spices you like, optional",
    ]);
  });

  it.each([
    ["1 tsp each cumin, coriander, and paprika", ["1 tsp cumin", "1 tsp coriander", "1 tsp paprika"]],
    ["½ tsp each: salt and pepper", ["1/2 tsp salt", "1/2 tsp pepper"]],
    ["1 can each black beans and corn", ["1 can black beans", "1 can corn"]],
    ["a pinch each of salt and sugar", ["a pinch of salt", "a pinch of sugar"]],
    ["1 tsp each cumin and coriander, toasted", ["1 tsp cumin, toasted", "1 tsp coriander, toasted"]],
    ["1 tsp each thyme and/or sage", ["1 tsp thyme, and/or", "1 tsp sage, and/or"]],
    ["1 each red, yellow and green bell pepper", ["1 red bell pepper", "1 yellow bell pepper", "1 green bell pepper"]],
    ["1 tbsp each lemon and orange zest", ["1 tbsp lemon zest", "1 tbsp orange zest"]],
    ["1 tbsp each honey and lemon juice", ["1 tbsp honey", "1 tbsp lemon juice"]],
    ["1 cup each milk and half and half", ["1 cup milk", "1 cup half-and-half"]],
    ["2 tsp cinnamon (plus 1/2 tsp nutmeg)", ["2 tsp cinnamon", "1/2 tsp nutmeg"]],
    ["2 tsp salt, plus 1 tsp each cumin and paprika", ["2 tsp salt", "1 tsp cumin", "1 tsp paprika"]],
    ["2 tsp cinnamon (plus 1/2 tsp ginger)", ["2 tsp cinnamon", "1/2 tsp ground ginger"]],
    ["1 tbsp each ginger and garlic", ["1 tbsp ginger", "1 tbsp garlic"]],
    ["1 tsp each fresh ginger and nutmeg", ["1 tsp fresh ginger", "1 tsp nutmeg"]],
    ["1 cup flour (plus 1 tbsp sugar), sifted", ["1 cup flour, sifted", "1 tbsp sugar"]],
  ])("splits %s", (raw, expected) => {
    expect(splitIngredientLine(raw)).toEqual(expected);
  });

  it.each([
    "2 cups all-purpose flour",
    "Salt and pepper to taste",
    "4 chicken breasts (6 oz each)",
    "2 cans beans, 14 oz each",
    "1 cup flour (plus 2 tablespoons for dusting)",
    "1 cup flour (plus 30g for dusting)",
    "1 cup butter (plus 1 tablespoon more, melted)",
    "1 cup plus 2 tablespoons flour",
    "1 cup flour, plus more for dusting",
    "1 tsp each red and lemon",
    "1 cup sugar (plus 1 tsp salt and 1/2 tsp pepper)",
    "1 12 oz can of evaporated milk (or 1.5 cups whole milk)",
  ])("leaves %s alone", (raw) => {
    expect(splitIngredientLine(raw)).toEqual([raw]);
  });
});
