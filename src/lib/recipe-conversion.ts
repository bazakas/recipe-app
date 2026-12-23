import type { DisplayIngredient } from "@/lib/ingredient-display";
import type { ParsedIngredient } from "@/lib/ingredient-parser";
import { prisma } from "@/lib/prisma";
import { buildWeightMatcher, type WeightSource } from "@/lib/convert";

export type IngredientConversion = {
  gramsPerCup: number | null;
  matchedName: string | null;
  matchSource: "custom" | "chart" | null;
  matchScore: number | null;
};

/**
 * For each ingredient name, find the best grams-per-cup value, preferring the
 * user's custom weights over the King Arthur chart unless the chart has a more
 * specific entry (a custom "sugar" shouldn't apply to "brown sugar"). Returned in the same order
 * as `names`. Conversion math (scaling + volume->grams) happens client-side so
 * it stays instant as the user adjusts scale.
 */
export async function annotateIngredientWeights(
  userId: string,
  names: (string | null)[],
): Promise<IngredientConversion[]> {
  const [chart, custom] = await Promise.all([
    prisma.weightChart.findMany({
      select: { name: true, gramsPerCup: true },
      orderBy: { name: "asc" }, // ties go to the first, so keep it stable
    }),
    prisma.customWeight.findMany({
      where: { userId },
      select: { name: true, gramsPerCup: true },
    }),
  ]);

  const chartMatcher = buildWeightMatcher(chart as WeightSource[]);
  const customMatcher = buildWeightMatcher(
    custom.map((c) => ({ name: c.name, gramsPerCup: c.gramsPerCup })),
    { custom: true },
  );

  return names.map((name) => {
    if (!name) {
      return { gramsPerCup: null, matchedName: null, matchSource: null, matchScore: null };
    }
    const customMatch = customMatcher(name);
    const chartMatch = chartMatcher(name);
    if (customMatch && customMatch.specificity >= (chartMatch?.specificity ?? 0)) {
      return {
        gramsPerCup: customMatch.source.gramsPerCup,
        matchedName: customMatch.source.name,
        matchSource: "custom",
        matchScore: customMatch.score,
      };
    }
    if (chartMatch) {
      return {
        gramsPerCup: chartMatch.source.gramsPerCup,
        matchedName: chartMatch.source.name,
        matchSource: "chart",
        matchScore: chartMatch.score,
      };
    }
    return { gramsPerCup: null, matchedName: null, matchSource: null, matchScore: null };
  });
}

/** Text to look an ingredient's weight up by. */
function lookupName(ing: ParsedIngredient): string | null {
  if (!ing.name) return null;
  // The note can say which kind it is ("salt, kosher"), and so can a substitute
  // ("Diamond Crystal or 1/2 tsp Morton kosher salt").
  const withNote = ing.note ? `${ing.name}, ${ing.note}` : ing.name;
  return ing.substitute ? `${withNote} or ${ing.substitute.ingredient.raw}` : withNote;
}

/** Attach weights to parsed ingredients and to any substitutes they offer. */
export async function withWeights(
  userId: string,
  ingredients: ParsedIngredient[],
): Promise<DisplayIngredient[]> {
  const names: (string | null)[] = [];
  const collect = (ing: ParsedIngredient, fallback: string | null) => {
    // "1 can milk (or 1.5 cups)" means 1.5 cups of the same thing.
    const name = lookupName(ing) ?? fallback;
    names.push(name);
    if (ing.substitute) collect(ing.substitute.ingredient, name);
  };
  for (const ing of ingredients) collect(ing, null);

  const conversions = await annotateIngredientWeights(userId, names);
  let next = 0;
  const attach = (ing: ParsedIngredient): DisplayIngredient => {
    const conversion = conversions[next++];
    const substitute = ing.substitute && {
      ...ing.substitute,
      ingredient: attach(ing.substitute.ingredient),
    };
    return { ...ing, conversion, substitute };
  };
  return ingredients.map(attach);
}
