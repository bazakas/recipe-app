import { describe, it, expect } from "vitest";
import {
  formatAmount,
  formatSubstitute,
  needsWeight,
  type DisplayIngredient,
  type UnitMode,
} from "@/lib/ingredient-display";
import { parseIngredient, type ParsedIngredient } from "@/lib/ingredient-parser";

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
const ingredient = (raw: string, gramsPerCup: number | null) =>
  attach(parseIngredient(raw), gramsPerCup);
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

describe("formatSubstitute", () => {
  const sub = (raw: string, mode: UnitMode, factor = 1) =>
    formatSubstitute(ingredient(raw, 227), factor, mode);
  const MILK = "1 12 oz can of evaporated milk (or 1.5 cups whole milk)";

  it("converts the substitute's amount", () => {
    expect(sub(MILK, "grams")).toBe("(or 341 g whole milk)");
    expect(sub(MILK, "volume")).toBe("(or 1 ½ cups whole milk)");
  });
  it("scales the substitute's amount", () => {
    expect(sub(MILK, "grams", 2)).toBe("(or 681 g whole milk)");
    expect(sub(MILK, "volume", 2)).toBe("(or 3 cups whole milk)");
  });
  it("works without parentheses", () => {
    expect(sub("1 cup sour cream or 1 cup yogurt", "grams")).toBe("or 227 g yogurt");
  });
  it("returns null when there's no substitute", () => {
    expect(sub("1 cup milk", "grams")).toBeNull();
  });
});
