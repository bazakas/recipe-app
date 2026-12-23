import { computeCups, computeGrams, roundGrams } from "@/lib/convert";
import type { Measure, ParsedIngredient, Substitute } from "@/lib/ingredient-parser";
import { formatQuantity } from "@/lib/quantity";
import type { IngredientConversion } from "@/lib/recipe-conversion";
import { resolveSpecialMeasure } from "@/lib/special-measures";
import { unitKind, unitLabel, type CanonicalUnit, type UnitKind } from "@/lib/units";

/** Turns a parsed ingredient into the amount shown on the recipe page. */

export type UnitMode = "grams" | "volume";

export type DisplayIngredient = Pick<
  ParsedIngredient,
  "raw" | "quantity" | "quantityMax" | "unit" | "name" | "note" | "plus" | "alternates"
> & {
  conversion: IngredientConversion;
  substitute: Substitute<DisplayIngredient> | null;
};

type Amount = { quantity: number; quantityMax: number | null };

/** Effective measure for an ingredient, applying special-case units. */
function effectiveMeasure(ing: DisplayIngredient) {
  const gpc = ing.conversion.gramsPerCup;
  if (ing.quantity == null) return null;
  const special = resolveSpecialMeasure(ing.raw, ing.quantity, ing.unit);
  if (!special) {
    return { quantity: ing.quantity, quantityMax: ing.quantityMax, unit: ing.unit, gpc };
  }
  const mult = special.quantity / ing.quantity;
  return {
    quantity: special.quantity,
    quantityMax: ing.quantityMax != null ? ing.quantityMax * mult : null,
    unit: special.unit as CanonicalUnit | null,
    gpc: special.gramsPerCupOverride ?? gpc,
  };
}

/** The recipe's own figure in the given kind of unit, preferring metric. */
function statedMeasure(ing: DisplayIngredient, kind: UnitKind): Measure | null {
  const matches = ing.alternates.filter((m) => unitKind(m.unit) === kind);
  const metric = matches.find((m) => m.unit === "gram" || m.unit === "kilogram");
  return metric ?? matches[0] ?? null;
}

/** Guess whether a recipe is written in weight or volume, for the default mode. */
export function detectMode(ingredients: DisplayIngredient[]): UnitMode {
  let volume = 0;
  let weight = 0;
  for (const ing of ingredients) {
    const unit = effectiveMeasure(ing)?.unit;
    if (!unit) continue;
    if (unitKind(unit) === "weight") weight++;
    else if (unitKind(unit) === "volume") volume++;
  }
  return weight > volume ? "grams" : "volume";
}

/** Add up measures after converting each one; null if any can't be converted. */
function total(
  parts: { quantity: number; quantityMax: number | null; unit: CanonicalUnit | null }[],
  convert: (quantity: number, unit: CanonicalUnit | null) => number | null,
): Amount | null {
  let min = 0;
  let max = 0;
  for (const p of parts) {
    const lo = convert(p.quantity, p.unit);
    const hi = convert(p.quantityMax ?? p.quantity, p.unit);
    if (lo == null || hi == null) return null;
    min += lo;
    max += hi;
  }
  const isRange = parts.some((p) => p.quantityMax != null);
  return { quantity: min, quantityMax: isRange ? max : null };
}

function range(a: Amount, format: (n: number) => string | number): string {
  return a.quantityMax != null
    ? `${format(a.quantity)}–${format(a.quantityMax)}`
    : `${format(a.quantity)}`;
}

/** Label matching the rounded number on screen, so 1.04 reads "1 cup". */
function label(unit: CanonicalUnit, a: Amount): string {
  const n = a.quantityMax ?? a.quantity;
  return unitLabel(unit, formatQuantity(n) === "1" ? 1 : n);
}

function written(m: Amount & { unit: CanonicalUnit | null }, factor: number): string {
  const scaled = {
    quantity: m.quantity * factor,
    quantityMax: m.quantityMax != null ? m.quantityMax * factor : null,
  };
  return range(scaled, formatQuantity) + (m.unit ? ` ${label(m.unit, scaled)}` : "");
}

/**
 * The scaled amount in the chosen units. A conversion printed in the recipe
 * wins; otherwise it's worked out from the weight chart, and when neither is
 * possible the amount stays as written.
 */
export function formatAmount(
  ing: DisplayIngredient,
  factor: number,
  mode: UnitMode,
): string | null {
  const eff = effectiveMeasure(ing);
  if (!eff) return null;
  const parts = [eff, ...ing.plus];
  const kind = eff.unit ? unitKind(eff.unit) : null;

  if (mode === "grams") {
    const isMetric = eff.unit === "gram" || eff.unit === "kilogram";
    const stated = isMetric ? null : statedMeasure(ing, "weight");
    const source = stated ? [stated] : parts;
    const grams = total(source, (q, u) => computeGrams(q * factor, u, eff.gpc));
    if (grams) return `${range(grams, roundGrams)} g`;
  } else if (kind === "weight") {
    // Only weights are converted to volume; amounts already written as a volume
    // stay in their (more readable) original units.
    const stated = statedMeasure(ing, "volume");
    if (stated) return written(stated, factor);
    const cups = total(parts, (q, u) => computeCups(q * factor, u, eff.gpc));
    if (cups) return `${range(cups, formatQuantity)} ${label("cup", cups)}`;
  }

  return parts.map((p) => written(p, factor)).join(" + ");
}

/** Whether a custom weight would let this ingredient show in the chosen units. */
export function needsWeight(ing: DisplayIngredient, mode: UnitMode): boolean {
  const eff = effectiveMeasure(ing);
  if (!eff?.unit || eff.gpc != null) return false;
  const kind = unitKind(eff.unit);
  if (mode === "grams") return kind === "volume" && !statedMeasure(ing, "weight");
  return kind === "weight" && !statedMeasure(ing, "volume");
}

/** The substitute as text in the chosen units: "(or 341 g whole milk)". */
export function formatSubstitute(
  ing: DisplayIngredient,
  factor: number,
  mode: UnitMode,
): string | null {
  if (!ing.substitute) return null;
  const { lead, parenthesized, ingredient } = ing.substitute;
  const text = [
    lead,
    formatAmount(ingredient, factor, mode),
    ingredient.note ? `${ingredient.name ?? ""}, ${ingredient.note}` : ingredient.name,
    formatSubstitute(ingredient, factor, mode),
  ]
    .filter(Boolean)
    .join(" ");
  return parenthesized ? `(${text})` : text;
}
