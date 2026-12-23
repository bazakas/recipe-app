import { describe, it, expect } from "vitest";
import { searchRecipes } from "@/lib/library-search";

const recipes = [
  { title: "Weeknight Pasta", notes: "Great with lemon", ingredients: ["1 lb chicken thighs", "2 tomatoes"], tags: ["dinner"] },
  { title: "Lemon Chicken", notes: null, ingredients: ["2 lemons", "1 jalapeño"], tags: [] },
  { title: "Licorice Drops", notes: null, ingredients: ["1 cup sugar", "1 cup blueberries"], tags: [] },
];
const find = (q: string) => searchRecipes(recipes, q).map((r) => r.title);

describe("searchRecipes", () => {
  it("needs every word, anywhere in the recipe, with title matches first", () => {
    expect(find("chicken lemon")).toEqual(["Lemon Chicken", "Weeknight Pasta"]);
    expect(find("chicken sugar")).toEqual([]);
  });
  it("matches words from their start", () => {
    expect(find("rice")).toEqual([]);
    expect(find("lico")).toEqual(["Licorice Drops"]);
  });
  it("ignores plurals, accents and case", () => {
    expect(find("Tomato")).toEqual(["Weeknight Pasta"]);
    expect(find("lemons")).toEqual(["Lemon Chicken", "Weeknight Pasta"]);
    expect(find("jalapeno")).toEqual(["Lemon Chicken"]);
    expect(find("jalapeños")).toEqual(["Lemon Chicken"]);
    expect(find("blueberry")).toEqual(["Licorice Drops"]);
  });
  it("searches tags", () => {
    expect(find("dinner chicken")).toEqual(["Weeknight Pasta"]);
  });
  it("returns everything for a blank search", () => {
    expect(find("  ")).toHaveLength(3);
    expect(find("!!")).toHaveLength(3);
  });
});
