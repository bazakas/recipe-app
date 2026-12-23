import { toCups, toGrams, unitKind, type CanonicalUnit } from "@/lib/units";

/**
 * Gram conversion + ingredient-name matching against the weight chart.
 * Pure functions so they can run on the server (with DB data) or the client
 * (with a preloaded chart).
 */

/** The weight found for an ingredient, and where it came from. */
export type IngredientConversion = {
  gramsPerCup: number | null;
  matchedName: string | null;
  matchSource: "custom" | "chart" | null;
  matchScore: number | null;
};

export type WeightSource = {
  name: string;
  gramsPerCup: number | null;
};

// Words that don't change what an ingredient weighs enough to matter, so they're
// ignored when matching names. Forms that do matter (dried, cooked, powdered…)
// are deliberately not here; see FORMS.
export const NOISE = new Set(
  (
    "a an and of the to taste optional divided packed firmly loosely lightly sifted " +
    "unsifted finely freshly roughly coarsely thinly fine coarse fresh large small " +
    "medium extra chopped minced diced sliced cubed crushed shredded grated melted " +
    "softened chilled cold warm hot lukewarm boiling room temperature unsalted salted " +
    "toasted roasted raw beaten drained rinsed peeled organic good quality ripe"
  ).split(" "),
);

// Forms with a very different density from the plain ingredient. An ingredient
// only matches a chart entry in the same form: "milk" is never dried milk.
const FORMS = new Set(
  (
    "dried powder powdered evaporated condensed cooked candied crystallized popped " +
    "ground flaky"
  ).split(" "),
);

// Everyday names for ingredients the chart lists under a different name. A null
// target means the chart has nothing suitable even though the name looks close.
const ALIASES: Record<string, string | null> = {
  "ap flour": "All-Purpose Flour",
  "plain flour": "All-Purpose Flour",
  "white flour": "All-Purpose Flour",
  "unbleached flour": "All-Purpose Flour",
  "whole wheat flour": "Whole Wheat Flour (Premium 100%)",
  "gluten free flour": "Gluten-Free Measure for Measure Flour",
  "rye flour": "Medium Rye Flour",
  "cake flour": "Unbleached Cake Flour",
  "tapioca flour": "Tapioca starch or flour",
  "tapioca starch": "Tapioca starch or flour",
  "ground almonds": "Almond meal",
  "powdered sugar": "Confectioners' sugar (unsifted)",
  "icing sugar": "Confectioners' sugar (unsifted)",
  "caster sugar": "Baker's Special Sugar (superfine sugar, castor sugar)",
  "castor sugar": "Baker's Special Sugar (superfine sugar, castor sugar)",
  "superfine sugar": "Baker's Special Sugar (superfine sugar, castor sugar)",
  milk: "Milk (fresh)",
  "evaporated milk": "Milk (evaporated)",
  "condensed milk": "Sweetened condensed milk",
  "milk powder": "Dried nonfat milk (powdered)",
  "powdered milk": "Dried nonfat milk (powdered)",
  "dry milk": "Dried nonfat milk (powdered)",
  "heavy cream": "Cream (heavy cream, light cream, or half & half)",
  "whipping cream": "Cream (heavy cream, light cream, or half & half)",
  "half half": "Cream (heavy cream, light cream, or half & half)",
  "ice cream": null,
  "whipped cream": null,
  cheese: null, // only the named cheeses below
  "cheddar cheese": "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  cheddar: "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  "mozzarella cheese": "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  mozzarella: "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  "jack cheese": "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  "swiss cheese": "Cheese (grated cheddar, jack, mozzarella, or Swiss)",
  "parmesan cheese": "Cheese (grated Parmesan)",
  parmesan: "Cheese (grated Parmesan)",
  "feta cheese": "Cheese (Feta)",
  feta: "Cheese (Feta)",
  "ricotta cheese": "Cheese (Ricotta)",
  ricotta: "Cheese (Ricotta)",
  mascarpone: "Mascarpone cheese",
  "apple butter": null,
  "cocoa powder": "Cocoa (unsweetened)",
  "cacao powder": "Cocoa (unsweetened)",
  // Rolled and old-fashioned oats are the same thing; the chart's "Rolled" entry
  // is King Arthur's own product.
  oats: "Oats (old-fashioned or quick-cooking)",
  "rolled oats": "Oats (old-fashioned or quick-cooking)",
  "king arthur rolled oats": "Oats (King Arthur Rolled)",
  rice: "Rice (long grain, dry)",
  "cauliflower rice": null,
  breadcrumbs: "Breadcrumbs (dried)",
  "bread crumbs": "Breadcrumbs (dried)",
  "panko breadcrumbs": "Breadcrumbs (Japanese Panko)",
  "panko bread crumbs": "Breadcrumbs (Japanese Panko)",
  panko: "Breadcrumbs (Japanese Panko)",
  "graham cracker crumbs":
    "Graham cracker crumbs (store-bought or crushed from whole)",
  "neutral oil": "Vegetable oil",
  "canola oil": "Vegetable oil",
  "sunflower oil": "Vegetable oil",
  "sesame oil": "Vegetable oil",
  "avocado oil": "Vegetable oil",
  "grapeseed oil": "Vegetable oil",
  "peanut oil": "Vegetable oil",
  shortening: "Vegetable shortening",
  "corn starch": "Cornstarch",
  "lime juice": "Key Lime Juice",
  vanilla: "Vanilla Extract",
  pumpkin: "Pumpkin purée",
  "green onions": "Scallions (sliced)",
  blueberries: "Berries (frozen)",
  blackberries: "Berries (frozen)",
  "shredded carrots": "Carrots (grated)",
  "grated carrots": "Carrots (grated)",
  "pecan halves": "Pecans (whole)",
  "walnut halves": "Walnuts (whole)",
  pistachios: "Pistachio nuts (shelled)",
  jam: "Jam or preserves",
  preserves: "Jam or preserves",
  tahini: "Tahini paste",
};

// Names too generic to match as the tail of a longer one: "flour" alone means
// all-purpose, but "cassava flour" is something else.
const EXACT_ALIASES: Record<string, string> = {
  flour: "All-Purpose Flour",
  cream: "Cream (heavy cream, light cream, or half & half)",
};

const TABLE_SALT = "Salt (table)";
const DIAMOND_KOSHER_SALT = "Salt (Kosher, Diamond Crystal)";
const MORTON_KOSHER_SALT = "Salt (Kosher, Morton's)";

export function singular(word: string): string {
  if (/ies$/.test(word) && word.length > 4) return word.slice(0, -3) + "y";
  if (/oes$/.test(word)) return word.slice(0, -2);
  if (/[^su]s$/.test(word)) return word.slice(0, -1);
  return word;
}

/** Lowercase singular words, without accents, punctuation or parentheticals. */
function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map(singular);
}

const withoutNoise = (ws: string[]) => ws.filter((w) => !NOISE.has(w));

/** The words of an ingredient name that identify it, for matching. */
export function normalizeName(name: string): string {
  // Ignore trailing asides: "butter, melted", "flour for dusting".
  const main = name.replace(/\([^)]*\)/g, " ").split(/[,;]|\s(?:for|plus|or|at|such as)\s/i)[0];
  return withoutNoise(words(main)).join(" ");
}

/**
 * Which chart entry a salt uses. A cup of salt weighs anywhere from 128 to 288 g
 * depending on the kind, so the kind has to come from the recipe:
 * - kosher salt is Diamond Crystal unless the recipe names Morton's
 * - flaky salt isn't on the chart, so it isn't converted (null)
 * - anything else is table salt
 * Returns undefined when the ingredient isn't salt.
 */
function saltEntry(rawName: string): string | null | undefined {
  const text = rawName.toLowerCase().replace(/[()]/g, " ");
  // Alternatives and extras ("plus flaky salt for serving") don't count.
  const main = text.split(/\b(?:or|plus|and|for)\b/)[0];
  const brand = text.match(/\b(?:diamond crystal|morton)/)?.[0]; // first one named
  // "Diamond Crystal or 1/2 tsp Morton kosher salt" names the salt at the end.
  const brandFirst = /^\s*(?:diamond crystal|morton)/.test(main) && /\bkosher salt\b/.test(text);

  if (!brandFirst && !/\bsalt$/.test(normalizeName(rawName))) return undefined;
  if (/\b(?:flak(?:y|e|es|ed)|maldon)\b/.test(main)) return null;
  if (brandFirst || /\bkosher\b/.test(main)) {
    return brand === "morton" ? MORTON_KOSHER_SALT : DIAMOND_KOSHER_SALT;
  }
  return TABLE_SALT;
}

export type WeightMatch = {
  source: WeightSource;
  score: number; // 0..1 confidence
  /** How many words of the name were matched; more means a closer match. */
  specificity: number;
};

type Candidate = {
  source: WeightSource | null;
  key: string[]; // words that must end the ingredient name
  qualifiers: Set<string>; // tie-breakers from the rest of the chart name
  forms: Set<string>;
  exactOnly: boolean;
};

/**
 * Build a reusable matcher over a chart. An entry matches when its name is the
 * whole ingredient name or the end of it, since the last words say what the
 * thing is: "bread flour" is a flour, but "rice vinegar" isn't rice.
 *
 * Pass `custom` for weights the user named themselves, which skip the aliases.
 */
export function buildWeightMatcher(
  sources: WeightSource[],
  { custom = false }: { custom?: boolean } = {},
) {
  const usable = sources.filter((s) => s.gramsPerCup != null);
  const candidates: Candidate[] = [];

  const formsIn = (ws: Iterable<string>) => new Set([...ws].filter((w) => FORMS.has(w)));

  for (const source of usable) {
    const all = words(source.name.replace(/[()]/g, " "));
    // "Almonds, whole (unblanched)" is almonds; "A / B" lists two names.
    for (const base of source.name.replace(/\(.*$/, "").split(/[;,].*$|\s\/\s/)) {
      const key = withoutNoise(words(base));
      if (!key.length) continue;
      const qualifiers = new Set(all.filter((w) => !key.includes(w)));
      candidates.push({ source, key, qualifiers, forms: formsIn(all), exactOnly: false });
    }
  }

  if (!custom) {
    const byName = new Map(usable.map((s) => [s.name, s]));
    const addAlias = (name: string, target: string | null, exactOnly: boolean) => {
      const source = target == null ? null : byName.get(target);
      if (source === undefined) return; // this chart doesn't have the entry
      const key = withoutNoise(words(name));
      // The alias already says which form it means.
      const alias = { source, key, qualifiers: new Set<string>(), forms: formsIn(key), exactOnly };
      candidates.unshift(alias);
    };
    for (const [name, target] of Object.entries(ALIASES)) addAlias(name, target, false);
    for (const [name, target] of Object.entries(EXACT_ALIASES)) addAlias(name, target, true);
  }

  return function match(rawName: string): WeightMatch | null {
    const name = normalizeName(rawName).split(" ").filter(Boolean);
    if (!name.length) return null;
    // Only this ingredient's own words: "milk or evaporated milk" is milk.
    const described = new Set(words(rawName.split(/\s(?:or|plus|for)\s/i)[0]));
    const nameForms = formsIn(name);

    const salt = custom ? undefined : saltEntry(rawName);
    if (salt === null) return null;
    if (salt) {
      const source = usable.find((s) => s.name === salt);
      if (source) return { source, score: 1, specificity: salt === TABLE_SALT ? 1 : 2 };
    }

    let best: { candidate: Candidate; rank: number[] } | null = null;
    for (const c of candidates) {
      if (c.key.length > name.length) continue;
      if (c.exactOnly && c.key.length !== name.length) continue;
      const tail = name.slice(-c.key.length);
      if (!c.key.every((w, i) => w === tail[i])) continue;
      // Forms must agree, except that a user's own "cinnamon" covers "ground
      // cinnamon" too.
      if ([...c.forms].some((f) => !described.has(f))) continue;
      if ([...nameForms].some((f) => !c.forms.has(f) && !(custom && f === "ground"))) continue;

      const shared = [...c.qualifiers].filter((q) => described.has(q)).length;
      // Longest name first, then most shared qualifiers, then fewest unshared.
      const rank = [c.key.length, shared, shared - c.qualifiers.size];
      if (!best || compareRanks(rank, best.rank) > 0) best = { candidate: c, rank };
    }

    if (!best?.candidate.source) return null;
    const { source, key } = best.candidate;
    return { source, score: key.length === name.length ? 1 : 0.85, specificity: key.length };
  };
}

function compareRanks(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * Convert an ingredient amount to grams.
 * - weight units convert directly (oz, lb, kg -> g)
 * - volume units need a grams-per-cup value from the chart / custom weight
 * Returns null when conversion isn't possible.
 */
export function computeGrams(
  quantity: number | null,
  unit: CanonicalUnit | null,
  gramsPerCup: number | null,
): number | null {
  if (quantity == null || unit == null) return null;

  if (unitKind(unit) === "weight") {
    return toGrams(quantity, unit);
  }
  if (unitKind(unit) === "volume") {
    const cups = toCups(quantity, unit);
    if (cups == null || gramsPerCup == null) return null;
    return cups * gramsPerCup;
  }
  return null;
}

/** Round grams for display (nearest gram, or 1 decimal under 10g). */
export function roundGrams(grams: number): number {
  return grams < 10 ? Math.round(grams * 10) / 10 : Math.round(grams);
}

/**
 * Convert an ingredient amount to US cups.
 * - volume units convert directly (tbsp, tsp -> cups)
 * - weight units need a grams-per-cup value (grams / gramsPerCup)
 * Returns null when conversion isn't possible.
 */
export function computeCups(
  quantity: number | null,
  unit: CanonicalUnit | null,
  gramsPerCup: number | null,
): number | null {
  if (quantity == null || unit == null) return null;

  if (unitKind(unit) === "volume") {
    return toCups(quantity, unit);
  }
  if (unitKind(unit) === "weight") {
    const grams = toGrams(quantity, unit);
    if (grams == null || gramsPerCup == null || gramsPerCup === 0) return null;
    return grams / gramsPerCup;
  }
  return null;
}
