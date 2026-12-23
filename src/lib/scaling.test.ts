import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWeightMatcher, computeCups, computeGrams, type WeightSource } from "@/lib/convert";
import { formatAmount, needsWeight, type DisplayIngredient } from "@/lib/ingredient-display";
import { parseIngredient } from "@/lib/ingredient-parser";
import { splitIngredientLine } from "@/lib/ingredient-split";
import { formatQuantity, parseNumericAmount, normalizeFractionGlyphs } from "@/lib/quantity";
import { formatStepIngredient, matchStepIngredients } from "@/lib/step-ingredients";
import { UNIT_TOKENS, normalizeUnit, unitKind, unitLabel } from "@/lib/units";

/** Things that must hold for any amount, checked over many of them. */

const chart = JSON.parse(readFileSync("prisma/seed-data/weight-chart.json", "utf8")) as WeightSource[];
const match = buildWeightMatcher(chart);

function display(raw: string): DisplayIngredient {
  const parsed = parseIngredient(raw);
  const found = parsed.name ? match(parsed.name) : null;
  return {
    ...parsed,
    substitute: null,
    conversion: {
      gramsPerCup: found?.source.gramsPerCup ?? null,
      matchedName: found?.source.name ?? null,
      matchSource: found ? "chart" : null,
      matchScore: found?.score ?? null,
    },
  };
}

describe("quantities", () => {
  it("survive being shown and read back, within rounding", () => {
    for (let eighths = 1; eighths <= 80; eighths++) {
      const value = eighths / 8;
      const read = parseNumericAmount(normalizeFractionGlyphs(formatQuantity(value)));
      expect(read).toBeCloseTo(value, 6);
    }
    for (let i = 10; i < 1000; i++) {
      const value = i / 97;
      const read = parseNumericAmount(normalizeFractionGlyphs(formatQuantity(value)))!;
      expect(Math.abs(read - value)).toBeLessThanOrEqual(0.0451);
    }
  });
});

describe("units", () => {
  it.each(UNIT_TOKENS)("%s is understood after a number", (unit) => {
    const canonical = normalizeUnit(unit)!;
    expect(parseIngredient(`3 ${unit} flour`)).toMatchObject({ quantity: 3, unit: canonical, name: "flour" });
    expect(unitLabel(canonical, 1)).toBeTruthy();
  });

  it("convert there and back", () => {
    for (const unit of new Set(UNIT_TOKENS.map((u) => normalizeUnit(u)!))) {
      const grams = computeGrams(2, unit, 120)!;
      const cups = computeCups(2, unit, 120)!;
      expect(grams / cups).toBeCloseTo(120, 6);
      expect(unitKind(unit)).toMatch(/volume|weight/);
    }
  });
});

describe("the weight chart", () => {
  it("has a believable weight for everything", () => {
    for (const { name, gramsPerCup } of chart) {
      if (gramsPerCup == null) continue;
      expect(gramsPerCup, name).toBeGreaterThan(2);
      expect(gramsPerCup, name).toBeLessThan(500);
    }
  });

  it.each([
    ["all-purpose flour", 120],
    ["granulated sugar", 198],
    ["brown sugar", 213],
    ["unsalted butter", 226],
    ["whole milk", 227],
    ["honey", 336],
    ["rolled oats", 89],
  ])("%s", (name, grams) => expect(match(name)?.source.gramsPerCup).toBe(grams));

  it.each(["rice vinegar", "cassava flour", "ground ginger", "flaky sea salt", "ice cream"])(
    "doesn't guess at %s",
    (name) => expect(match(name)).toBeNull(),
  );
});

describe("scaling", () => {
  const LINES = [
    "1 cup all-purpose flour",
    "2 to 3 tablespoons sugar",
    "1 cup plus 2 tablespoons flour",
    "1 cup (120g) flour",
    "250 g butter",
    "3 large eggs",
    "1 (14 oz) can coconut milk",
  ];

  it.each(LINES)("doubling is the same as writing twice as much: %s", (line) => {
    const ing = display(line);
    const twice: DisplayIngredient = {
      ...ing,
      quantity: ing.quantity! * 2,
      quantityMax: ing.quantityMax && ing.quantityMax * 2,
      plus: ing.plus.map((m) => ({ ...m, quantity: m.quantity * 2 })),
      alternates: ing.alternates.map((m) => ({ ...m, quantity: m.quantity * 2 })),
    };
    for (const mode of ["grams", "volume"] as const) {
      expect(formatAmount(ing, 2, mode)).toBe(formatAmount(twice, 1, mode));
    }
  });

  it("leaves lines without an amount alone", () => {
    const ing = display("Salt and pepper to taste");
    expect(formatAmount(ing, 3, "grams")).toBeNull();
    expect(needsWeight(ing, "grams")).toBe(false);
  });

  it("applies to the amounts under each step", () => {
    const ingredients = ["2 cups flour", "1 cup sugar"].map(display);
    const [first, second] = matchStepIngredients(
      ["Mix the flour with half of the sugar.", "Sprinkle over the remaining sugar."],
      ingredients,
    );
    const text = (s: typeof first) => s.map((i) => formatStepIngredient(i, ingredients, 2, "volume"));
    expect(text(first)).toEqual(["4 cups flour", "1 cup sugar"]);
    expect(text(second)).toEqual(["remaining 1 cup sugar"]);
  });
});

describe("odd input", () => {
  const ODD = ["", " ", "-", "()", "((((", "1", "½", "1/", "/2", "1 cup", "cup", "1 cup (", ")", "🍋", "1 🍋",
    "1 cup plus", "plus 1 cup", "or", "1 cup or", "1 or 2 eggs", "each", "1 tsp each", "1 tsp each a and"];

  it.each(ODD)("%j doesn't break anything", (line) => {
    const lines = splitIngredientLine(line);
    expect(lines.length).toBeGreaterThan(0);
    const ingredients = lines.map(display);
    for (const ing of ingredients) formatAmount(ing, 1.5, "grams");
    expect(matchStepIngredients(["Add everything.", line], ingredients)).toHaveLength(2);
  });

  it("long lines don't take long", () => {
    const start = performance.now();
    for (const line of ["1 cup " + "a ".repeat(2000), "1 cup " + "(".repeat(2000), "1 ".repeat(2000)]) {
      splitIngredientLine(line).forEach(parseIngredient);
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
