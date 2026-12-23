import { describe, expect, it } from "vitest";
import { formatAmount, type DisplayIngredient } from "@/lib/ingredient-display";
import { parseIngredient } from "@/lib/ingredient-parser";
import { formatQuantity } from "@/lib/quantity";
import { extractRecipeFromHtml } from "@/lib/recipe-parser";

/**
 * Bugs that are confirmed but not fixed yet, each written as what should
 * happen. `it.fails` passes while the bug is there and fails once it's fixed:
 * then change it to `it` and move it beside that file's other tests.
 */

const show = (raw: string, gramsPerCup: number | null, mode: "grams" | "volume", factor = 1) =>
  formatAmount(
    {
      ...parseIngredient(raw),
      substitute: null,
      conversion: { gramsPerCup, matchedName: null, matchSource: null, matchScore: null },
    } as DisplayIngredient,
    factor,
    mode,
  );

describe("KNOWN BUG: ingredient amounts", () => {
  // Many recipe sites write ½ as 1⁄2 with this slash (U+2044).
  it.fails.each([
    ["1⁄2 cup flour", 0.5],
    ["1 1⁄2 cups flour", 1.5],
  ])("reads the fraction slash in %s", (line, quantity) => {
    expect(parseIngredient(line)).toMatchObject({ quantity, unit: "cup", name: "flour" });
  });

  it.fails("reads a decimal comma", () => {
    expect(parseIngredient("1,5 cups milk")).toMatchObject({ quantity: 1.5, unit: "cup", name: "milk" });
  });

  it.fails.each(["1-inch piece ginger", "1 1/2-inch piece fresh ginger"])(
    "doesn't take a length for an amount: %s",
    (line) => expect(parseIngredient(line).name).not.toMatch(/^-/),
  );

  it.fails.each([
    ["2 T-bone steaks", "T-bone steaks"],
    ["1 quart-size bag", "quart-size bag"],
  ])("doesn't take part of a word for a unit: %s", (line, name) => {
    expect(parseIngredient(line)).toMatchObject({ unit: null, name });
  });

  it.fails("reads amounts after 'about'", () => {
    expect(parseIngredient("about 2 cups flour")).toMatchObject({ quantity: 2, unit: "cup" });
  });

  it.fails("reads a unit after 'heaping'", () => {
    expect(parseIngredient("1 heaping cup flour")).toMatchObject({ quantity: 1, unit: "cup" });
  });

  it.fails("doesn't divide by zero", () => {
    expect(Number.isFinite(parseIngredient("1/0 cup flour").quantity ?? 0)).toBe(true);
  });
});

describe("KNOWN BUG: displayed amounts", () => {
  it.fails("never shows a real amount as 0", () => {
    expect(show("5 g salt", 288, "volume")).not.toBe("0 cup"); // about ¾ teaspoon
    expect(show("1/8 teaspoon salt", 288, "volume", 0.25)).not.toBe("0 teaspoon");
  });

  it.fails("doesn't round a small amount up by half", () => {
    expect(formatQuantity(0.083)).not.toBe("⅛"); // 10 g of flour, in cups
  });

  it.fails("doesn't weigh nutritional yeast as baking yeast", () => {
    // Used 149 g a cup whatever the chart or the person's own weight says.
    expect(show("1 tablespoon nutritional yeast", 80, "grams")).toBe("5 g");
  });
});

describe("KNOWN BUG: importing", () => {
  const read = (recipe: object, wrap: (r: object) => object = (r) => r) =>
    extractRecipeFromHtml(
      `<script type="application/ld+json">${JSON.stringify(
        wrap({ "@type": "Recipe", name: "Test", recipeIngredient: ["1 egg"], ...recipe }),
      )}</script>`,
      "https://example.com/recipes/test",
    );

  it.fails("finds a recipe inside its web page's description", () => {
    const wrap = (mainEntity: object) => ({ "@type": "WebPage", mainEntity });
    expect(read({}, wrap).title).toBe("Test");
  });

  it.fails("completes a photo link that leaves out the site", () => {
    expect(read({ image: "/photos/a.jpg" }).imageUrl).toBe("https://example.com/photos/a.jpg");
  });

  it.fails("keeps separate steps separate", () => {
    const steps = ["Mix.", "Bake."];
    expect(read({ recipeInstructions: "Mix.\nBake." }).instructions).toEqual(steps);
    expect(read({ recipeInstructions: "<ol><li>Mix.</li><li>Bake.</li></ol>" }).instructions).toEqual(steps);
  });

  it.fails("decodes accented letters", () => {
    expect(read({ recipeIngredient: ["1 jalape&ntilde;o"] }).ingredients).toEqual(["1 jalapeño"]);
  });

  it.fails("only counts servings when the yield is servings", () => {
    // Shown as "Serves ~2" and "Serves ~1".
    expect(read({ recipeYield: "Makes 2 dozen cookies" }).servings).toBeNull();
    expect(read({ recipeYield: "1 loaf" }).servings).toBeNull();
  });
});
