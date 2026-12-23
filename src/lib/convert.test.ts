import { describe, it, expect } from "vitest";
import {
  normalizeName,
  buildWeightMatcher,
  computeGrams,
  computeCups,
  roundGrams,
  type WeightSource,
} from "@/lib/convert";
import chart from "../../prisma/seed-data/weight-chart.json";

describe("normalizeName", () => {
  it("keeps the identifying words, singular and without descriptors", () => {
    expect(normalizeName("Sugar (granulated white)")).toBe("sugar");
    expect(normalizeName("finely grated Parmesan cheese")).toBe("parmesan cheese");
    expect(normalizeName("chopped walnuts")).toBe("walnut");
    expect(normalizeName("butter at room temperature")).toBe("butter");
  });
  it("keeps forms that change the weight", () => {
    expect(normalizeName("dried cranberries")).toBe("dried cranberry");
  });
});

const CHART: WeightSource[] = [
  { name: "All-Purpose Flour", gramsPerCup: 120 },
  { name: "Sugar (granulated white)", gramsPerCup: 198 },
  { name: "Butter", gramsPerCup: 226 },
  { name: "Chocolate Chips", gramsPerCup: 170 },
  { name: "Honey", gramsPerCup: 336 },
  { name: "No Weight Ingredient", gramsPerCup: null },
];

describe("buildWeightMatcher", () => {
  const match = buildWeightMatcher(CHART);

  it("matches exact normalized names", () => {
    expect(match("granulated sugar")?.source.name).toBe("Sugar (granulated white)");
  });
  it("matches by containment", () => {
    expect(match("all-purpose flour")?.source.name).toBe("All-Purpose Flour");
  });
  it("returns null when nothing clears the confidence threshold", () => {
    expect(match("xyz nonexistent ingredient")).toBeNull();
  });
  it("ignores chart rows without a grams-per-cup value", () => {
    expect(match("no weight ingredient")).toBeNull();
  });
});

describe("matching the real King Arthur chart", () => {
  const match = buildWeightMatcher(chart);
  const grams = (name: string) => match(name)?.source.gramsPerCup ?? null;

  it.each([
    ["milk", 227],
    ["whole milk", 227],
    ["nonfat dry milk", 112],
    ["evaporated milk", 226],
    ["milk or 1/2 cup condensed milk", 227],
    ["powdered sugar", 113],
    ["confectioner's sugar", 113],
    ["dark brown sugar", 213],
    ["flour", 120],
    ["white whole wheat flour", 113],
    ["cake flour", 120],
    ["fresh ginger", 228],
    ["ginger", 228],
    ["grated ginger", 228],
    ["heavy whipping cream", 227],
    ["shredded cheddar cheese", 113],
    ["grated parmesan", 100],
    ["rolled oats", 89],
    ["old-fashioned rolled oats", 89],
    ["oats", 89],
    ["King Arthur rolled oats", 113],
    ["old-fashioned oats", 89],
    ["quick-cooking oats", 89],
    ["steel-cut oats", 140],
    ["dried cranberries", 114],
    ["cranberries", 99],
    ["cooked quinoa", 184],
    ["unsweetened shredded coconut", 53],
  ])("%s is %d g per cup", (name, expected) => {
    expect(grams(name)).toBe(expected);
  });

  it.each([
    "rice vinegar",
    "cooked rice",
    "ground cinnamon",
    "ground ginger",
    "powdered ginger",
    "ginger powder",
    "dried ginger",
    "garlic powder",
    "cassava flour",
    "goat cheese",
    "ice cream",
    "tomato sauce",
    "egg whites",
  ])("doesn't guess at %s", (name) => {
    expect(match(name)).toBeNull();
  });

  it.each([
    ["kosher salt", 128],
    ["coarse kosher salt", 128],
    ["salt, kosher", 128],
    ["Diamond Crystal kosher salt", 128],
    ["kosher salt, plus flaky sea salt for serving", 128],
    ["Diamond Crystal or 1/2 tsp Morton kosher salt", 128],
    ["Morton's kosher salt", 256],
    ["Morton kosher salt", 256],
    ["Morton’s coarse kosher salt", 256],
    ["kosher salt (such as Morton)", 256],
    ["salt", 288],
    ["table salt", 288],
    ["sea salt", 288],
    ["fine sea salt", 288],
    ["Morton salt", 288],
    ["flaky salt", null],
    ["flaky sea salt", null],
    ["sea salt flakes", null],
    ["Maldon salt", null],
  ])("salt: %s is %s g per cup", (name, expected) => {
    expect(grams(name)).toBe(expected);
  });

  it("doesn't depend on chart order", () => {
    const reversed = buildWeightMatcher([...chart].reverse());
    expect(reversed("milk")?.source.name).toBe("Milk (fresh)");
    expect(reversed("powdered sugar")?.source.gramsPerCup).toBe(113);
  });
});

describe("custom weights", () => {
  const match = buildWeightMatcher([{ name: "cinnamon", gramsPerCup: 125 }], { custom: true });
  it("covers the ground form of the user's ingredient", () => {
    expect(match("ground cinnamon")?.source.gramsPerCup).toBe(125);
  });
  it("doesn't use a custom salt for flaky salt", () => {
    const salt = buildWeightMatcher([{ name: "salt", gramsPerCup: 280 }], { custom: true });
    expect(salt("sea salt")?.source.gramsPerCup).toBe(280);
    expect(salt("flaky sea salt")).toBeNull();
  });
  it("doesn't apply to unrelated ingredients", () => {
    expect(match("cinnamon rolls")).toBeNull();
  });
});

describe("computeGrams", () => {
  it("converts volume to grams via grams-per-cup", () => {
    expect(computeGrams(1, "cup", 120)).toBeCloseTo(120, 6); // flour
    expect(computeGrams(0.5, "cup", 226)).toBeCloseTo(113, 6); // butter
    expect(computeGrams(2, "tablespoon", 226)).toBeCloseTo(28.25, 2);
  });
  it("converts weight units directly (ignores grams-per-cup)", () => {
    expect(computeGrams(4, "ounce", null)).toBeCloseTo(113.4, 1);
    expect(computeGrams(1, "pound", null)).toBeCloseTo(453.592, 2);
  });
  it("returns null when quantity, unit, or grams-per-cup is missing", () => {
    expect(computeGrams(null, "cup", 120)).toBeNull();
    expect(computeGrams(1, null, 120)).toBeNull();
    expect(computeGrams(1, "cup", null)).toBeNull();
  });
});

describe("computeCups", () => {
  it("converts weight to cups via grams-per-cup", () => {
    // 226 g butter at 226 g/cup = 1 cup
    expect(computeCups(226, "gram", 226)).toBeCloseTo(1, 6);
    // 8 oz cream cheese at 227 g/cup ~= 1 cup
    expect(computeCups(8, "ounce", 227)).toBeCloseTo(1, 1);
  });
  it("converts volume units directly to cups", () => {
    expect(computeCups(16, "tablespoon", null)).toBeCloseTo(1, 6);
    expect(computeCups(2, "cup", null)).toBe(2);
  });
  it("returns null when a weight can't be converted without grams-per-cup", () => {
    expect(computeCups(100, "gram", null)).toBeNull();
    expect(computeCups(1, null, 120)).toBeNull();
  });
});

describe("roundGrams", () => {
  it("rounds to whole grams at 10g and above", () => {
    expect(roundGrams(113.4)).toBe(113);
    expect(roundGrams(197.6)).toBe(198);
  });
  it("keeps one decimal below 10g", () => {
    expect(roundGrams(9.42)).toBe(9.4);
    expect(roundGrams(5.01)).toBe(5);
  });
});
