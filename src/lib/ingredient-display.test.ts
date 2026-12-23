import { describe, it, expect } from "vitest";
import { formatAmount, needsWeight, type UnitMode } from "@/lib/ingredient-display";
import { parseIngredient } from "@/lib/ingredient-parser";

function ingredient(raw: string, gramsPerCup: number | null) {
  return {
    ...parseIngredient(raw),
    conversion: { gramsPerCup, matchedName: null, matchSource: null, matchScore: null },
  };
}
const show = (raw: string, mode: UnitMode, factor = 1, gpc: number | null = 120) =>
  formatAmount(ingredient(raw, gpc), factor, mode);

describe("formatAmount", () => {
  it("prefers the recipe's own weight over the chart", () => {
    expect(show("1 cup (140g) flour", "grams")).toBe("140 g");
    expect(show("1 cup (140g) flour", "grams", 2)).toBe("280 g");
    expect(show("1 cup (5 oz) flour", "grams")).toBe("142 g");
  });
  it("prefers the recipe's own volume over the chart", () => {
    expect(show("140g (1 cup) flour", "volume")).toBe("1 cup");
    expect(show("140g (1 cup) flour", "volume", 2)).toBe("2 cups");
  });
  it("falls back to the chart when the recipe gives no equivalent", () => {
    expect(show("2 cups flour", "grams")).toBe("240 g");
    expect(show("240 g flour", "volume")).toBe("2 cups");
  });
  it("scales every part of a combined amount", () => {
    expect(show("1 cup plus 2 tablespoons water", "volume", 2)).toBe("2 cups + 4 tablespoons");
    expect(show("1 cup plus 2 tablespoons flour", "grams", 2)).toBe("270 g");
  });
  it("scales ranges", () => {
    expect(show("2-3 cups (240-360g) flour", "grams", 2)).toBe("480–720 g");
    expect(show("1-2 cups flour", "volume")).toBe("1–2 cups");
  });
  it("uses the singular when the rounded amount is 1", () => {
    expect(show("125 g flour", "volume")).toBe("1 cup");
  });
  it("shows the amount as written when it can't be converted", () => {
    expect(show("1 cup broth", "grams", 2, null)).toBe("2 cups");
    expect(show("salt to taste", "grams")).toBeNull();
  });
});

describe("needsWeight", () => {
  it("doesn't ask for a weight the recipe already gives", () => {
    expect(needsWeight(ingredient("1 cup (240g) broth", null), "grams")).toBe(false);
    expect(needsWeight(ingredient("1 cup broth", null), "grams")).toBe(true);
  });
});
