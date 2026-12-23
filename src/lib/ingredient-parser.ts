import { normalizeFractionGlyphs, parseNumericAmount } from "@/lib/quantity";
import {
  normalizeUnit,
  toCups,
  toGrams,
  unitKind,
  UNIT_TOKENS,
  type CanonicalUnit,
} from "@/lib/units";

/** An amount with a real unit, e.g. "120 g" or "2-3 tablespoons". */
export type Measure = {
  quantity: number;
  quantityMax: number | null;
  unit: CanonicalUnit;
};

export type ParsedIngredient = {
  raw: string;
  quantity: number | null;
  quantityMax: number | null; // upper bound for ranges like "1-2"
  unit: CanonicalUnit | null;
  name: string | null;
  note: string | null;
  /** Further amounts to add on: "1 cup plus 2 tablespoons" -> [2 tablespoon]. */
  plus: Measure[];
  /**
   * The recipe's own equivalents for the whole amount: "1 cup (120g)" ->
   * [120 gram]. These take priority over the weight chart.
   */
  alternates: Measure[];
  /**
   * A different ingredient that can be used instead, with its own amount:
   * "1 can evaporated milk (or 1.5 cups whole milk)".
   */
  substitute: Substitute<ParsedIngredient> | null;
};

export type Substitute<T> = {
  lead: string; // "or", "or about"
  parenthesized: boolean;
  ingredient: T;
};

// A number token: "1 1/2" or "1 and 1/2" (mixed), "1/2" (fraction), or
// "1"/"1.5" (decimal). Ordered so the mixed and fraction forms match before
// the bare integer. The optional "and"/"&" covers "1 and 1/2 cups".
export const NUMBER =
  "\\d+\\s+(?:(?:and|&)\\s+)?\\d+/\\d+|\\d+/\\d+|\\d{1,3}(?:,\\d{3})+(?!\\d)|\\d+(?:\\.\\d+)?";
// Range separators: "-", "–", "to".
export const RANGE = "\\s*(?:-|–|—|to)\\s*";

const LEADING_QTY_RE = new RegExp(
  `^\\s*(${NUMBER})(?:${RANGE}(${NUMBER}))?\\s*`,
);

// Longest-first alternation of all known unit spellings.
export const UNIT_ALT = UNIT_TOKENS.map((u) => u.replace(/[.]/g, "\\.")).join("|");
const LEADING_UNIT_RE = new RegExp(`^(${UNIT_ALT})\\b\\.?\\s*`, "i");

const MEASURE = `(${NUMBER})(?:${RANGE}(${NUMBER}))?\\s*-?\\s*(${UNIT_ALT})\\b\\.?`;
const APPROX = "(?:(?:about|approximately|approx\\.?|around|roughly|scant|heaping|~|≈)\\s*)?";

// A whole string that is just a measure: "120g", "about 4 1/4 oz", "1 lb total".
const ONLY_MEASURE_RE = new RegExp(`^${APPROX}${MEASURE}(?:\\s+total)?$`, "i");
// "/ 120g flour", "or 120 g flour", "120g flour" right after the first amount.
const NEXT_MEASURE_RE = new RegExp(
  `^(?:(?:[/|=,–—-]|or\\b)\\s*)?${APPROX}${MEASURE}\\s*`,
  "i",
);
// "flour, 120g" / "flour - 120g" at the end of the line.
const LAST_MEASURE_RE = new RegExp(`\\s*(?:[/|=,–—-]\\s*|\\sor\\s+|\\s)${APPROX}${MEASURE}$`, "i");
// "plus 2 tablespoons flour" right after the first amount.
const NEXT_PLUS_RE = new RegExp(`^(?:plus|and|\\+|&)\\s*${MEASURE}\\s*`, "i");
// "flour, plus 2 tablespoons" at the end of the line.
const LAST_PLUS_RE = new RegExp(`\\s*,?\\s+(?:plus|\\+)\\s*${MEASURE}$`, "i");

// "(6 oz each)" is the size of one item and "(plus 30g for dusting)" is an
// extra, so neither is an equivalent of the ingredient's amount.
const NOT_EQUIVALENT_RE = /\b(each|apiece|per|plus|extra|more|additional)\b/i;

// Grams per cup outside this range can't be a real food (popcorn is ~5, guava
// paste ~400), so the parenthetical must mean something else.
const MIN_DENSITY = 4;
const MAX_DENSITY = 500;

function toMeasure(m: RegExpMatchArray): Measure | null {
  const quantity = parseNumericAmount(m[1]);
  const unit = normalizeUnit(m[3]);
  if (quantity == null || unit == null) return null;
  return { quantity, quantityMax: m[2] ? parseNumericAmount(m[2]) : null, unit };
}

/** Size in the unit kind's base (cups or grams), for comparing measures. */
function baseAmount(m: Measure): number {
  return toCups(m.quantity, m.unit) ?? toGrams(m.quantity, m.unit) ?? 0;
}

function sameKind(a: Measure, b: Measure): boolean {
  return unitKind(a.unit) === unitKind(b.unit);
}

function isPlausible(a: Measure, b: Measure): boolean {
  if (sameKind(a, b)) return true;
  const [volume, weight] = unitKind(a.unit) === "volume" ? [a, b] : [b, a];
  const density = baseAmount(weight) / baseAmount(volume);
  return density >= MIN_DENSITY && density <= MAX_DENSITY;
}

/**
 * Pull the measures out of the text inside a parenthetical. Returns whatever
 * text is left over, or null when it holds no equivalent of `primary`.
 */
function readEquivalents(
  inner: string,
  primary: Measure,
): { measures: Measure[]; rest: string } | null {
  if (NOT_EQUIVALENT_RE.test(inner)) return null;
  const measures: Measure[] = [];
  const leftover: string[] = [];
  // Split on separators, but not inside a fraction ("1/2") or number ("1,000").
  for (const part of inner.split(/\s*(?:[;|=]|,(?!\d{3})|(?<!\d)\/|\/(?!\d)|\bor\b)\s*/i)) {
    const text = part.trim();
    if (!text) continue;
    const m = text.match(ONLY_MEASURE_RE);
    const measure = m && toMeasure(m);
    if (measure && isPlausible(primary, measure)) measures.push(measure);
    else leftover.push(text);
  }
  return measures.length ? { measures, rest: leftover.join(", ") } : null;
}

/** Take equivalents from the front: "(120g) flour", "/ 120g flour". */
function takeLeadingEquivalents(text: string, primary: Measure): [Measure[], string] {
  const found: Measure[] = [];
  let rest = text;
  for (;;) {
    const paren = rest.match(/^[([]([^)\]]*)[)\]]\s*/);
    if (paren) {
      const eq = readEquivalents(paren[1], primary);
      if (!eq) break;
      found.push(...eq.measures);
      rest = (eq.rest ? `(${eq.rest}) ` : "") + rest.slice(paren[0].length);
      if (eq.rest) break;
      continue;
    }
    const next = rest.match(NEXT_MEASURE_RE);
    const measure = next && toMeasure(next);
    if (!next || !measure || !isPlausible(primary, measure)) break;
    // "1 cup or 2 tablespoons" is a choice, not a conversion.
    if (sameKind(primary, measure) && !/^[/|=]/.test(rest)) break;
    found.push(measure);
    rest = rest.slice(next[0].length);
  }
  return [found, rest];
}

/** Take equivalents from the rest of the line: "flour (120g)", "flour, 120g". */
function takeTrailingEquivalents(text: string, primary: Measure): [Measure[], string] {
  const found: Measure[] = [];
  let rest = text.replace(/\s*[([]([^)\]]*)[)\]]/g, (whole, inner: string) => {
    const eq = readEquivalents(inner, primary);
    if (!eq) return whole;
    found.push(...eq.measures);
    return eq.rest ? ` (${eq.rest})` : "";
  });
  const last = rest.match(LAST_MEASURE_RE);
  const measure = last && toMeasure(last);
  if (
    last &&
    measure &&
    !sameKind(primary, measure) &&
    isPlausible(primary, measure) &&
    !NOT_EQUIVALENT_RE.test(rest)
  ) {
    found.push(measure);
    rest = rest.slice(0, last.index);
  }
  return [found, rest.trim()];
}

const SUBSTITUTE_LEAD = "(or(?:\\s+(?:about|approximately|use))?)\\s+";
const PAREN_SUBSTITUTE_RE = new RegExp(`\\s*[([]${SUBSTITUTE_LEAD}(\\d[^)\\]]*)[)\\]]`, "i");
const TAIL_SUBSTITUTE_RE = new RegExp(`(?<=\\w[)\\]]?),?\\s+${SUBSTITUTE_LEAD}(\\d.*)$`, "i");
const CONTAINER_RE = /^(?:cans?|jars?|tins?|packages?|pkgs?|packets?|bags?|box(?:es)?|cartons?|bottles?|containers?|blocks?)\b/i;

/** Take a substitute out of the line: "milk (or 1 cup cream)". */
function takeSubstitute(text: string): [ParsedIngredient["substitute"], string] {
  const paren = text.match(PAREN_SUBSTITUTE_RE);
  const m = paren ?? text.match(TAIL_SUBSTITUTE_RE);
  if (!m) return [null, text];

  const ingredient = parseIngredient(m[2]);
  const { unit, name, note } = ingredient;
  // Without a unit it could be a size ("or 9-inch pan"), and "or 14 oz can" is
  // one can however much the recipe is scaled. A bare "flour or 250 g" is the
  // same flour, not a substitute.
  if (!unit || (name && CONTAINER_RE.test(name)) || (!name && !paren)) return [null, text];
  // Another amount in the text wouldn't scale with this one, so leave it all as
  // written ("2% milk" is fine).
  if (/\d(?![\d.]*\s*%)/.test(`${name ?? ""} ${note ?? ""}`)) return [null, text];

  const rest = text.slice(0, m.index) + text.slice(m.index! + m[0].length);
  return [{ lead: m[1], parenthesized: Boolean(paren), ingredient }, rest];
}

function scaleMeasure(m: Measure, by: number): Measure {
  return {
    ...m,
    quantity: m.quantity * by,
    quantityMax: m.quantityMax != null ? m.quantityMax * by : null,
  };
}

/** Grow equivalents of one part so they cover the whole "1 cup plus 2 tbsp". */
function extendEquivalents(found: Measure[], part: Measure, all: Measure[]): Measure[] {
  const total = all.reduce((sum, m) => sum + baseAmount(m), 0);
  return found.map((m) => scaleMeasure(m, total / baseAmount(part)));
}

/**
 * Best-effort parse of a single ingredient line into structured parts. The raw
 * text is always preserved; structured fields are null when they can't be
 * confidently extracted.
 *
 * Examples:
 *   "1 1/2 cups all-purpose flour"      -> 1.5 cup / all-purpose flour
 *   "2 to 3 tablespoons olive oil"      -> 2..3 tablespoon / olive oil
 *   "1 large egg, beaten"               -> 1 / large egg (note: beaten)
 *   "1 cup (120g) flour"                -> 1 cup / flour, alternate 120 gram
 *   "1 cup plus 2 tablespoons flour"    -> 1 cup + 2 tablespoon / flour
 *   "Salt and pepper to taste"          -> null qty / salt and pepper to taste
 */
export function parseIngredient(rawInput: string): ParsedIngredient {
  const raw = rawInput.trim();
  const result: ParsedIngredient = {
    raw,
    quantity: null,
    quantityMax: null,
    unit: null,
    name: null,
    note: null,
    plus: [],
    alternates: [],
    substitute: null,
  };
  if (!raw) return result;

  let rest = normalizeFractionGlyphs(raw);

  // 1) Leading quantity (and optional range upper bound).
  const qtyMatch = rest.match(LEADING_QTY_RE);
  if (qtyMatch) {
    result.quantity = parseNumericAmount(qtyMatch[1]);
    if (qtyMatch[2]) result.quantityMax = parseNumericAmount(qtyMatch[2]);
    rest = rest.slice(qtyMatch[0].length);
  }

  // 2) Unit immediately after the quantity.
  if (result.quantity != null) {
    const unitMatch = rest.match(LEADING_UNIT_RE);
    if (unitMatch) {
      const canonical = normalizeUnit(unitMatch[1]);
      if (canonical) {
        result.unit = canonical;
        rest = rest.slice(unitMatch[0].length);
      }
    }
  }

  // 3) Added amounts ("plus 2 tablespoons") and the recipe's own equivalents
  //    ("(120g)"), which may sit before or after the ingredient name.
  if (result.quantity != null && result.unit != null) {
    const primary: Measure = {
      quantity: result.quantity,
      quantityMax: result.quantityMax,
      unit: result.unit,
    };
    let last = primary; // the part the next equivalent belongs to
    const perPart: Measure[][] = [];
    for (;;) {
      const [found, afterFound] = takeLeadingEquivalents(rest, last);
      perPart.push(found);
      rest = afterFound;
      const next = rest.match(NEXT_PLUS_RE);
      const measure = next && toMeasure(next);
      if (!next || !measure || !sameKind(primary, measure)) break;
      result.plus.push(measure);
      last = measure;
      rest = rest.slice(next[0].length);
    }

    [result.substitute, rest] = takeSubstitute(rest);

    const tailPlus = rest.match(LAST_PLUS_RE);
    const tailMeasure = tailPlus && toMeasure(tailPlus);
    let beforeTail = result.plus.length;
    if (tailPlus && tailMeasure && sameKind(primary, tailMeasure)) {
      rest = rest.slice(0, tailPlus.index);
      result.plus.push(tailMeasure);
    } else {
      beforeTail = -1;
    }

    const parts = [primary, ...result.plus];
    const [trailing, afterTrailing] = takeTrailingEquivalents(rest, primary);
    rest = afterTrailing;

    if (parts.length === 1) {
      result.alternates = [...perPart[0], ...trailing];
    } else if (perPart[0].length) {
      // "1 cup (120g) plus 2 tablespoons": the 120g covers only the cup.
      result.alternates = extendEquivalents(perPart[0], primary, parts);
    } else {
      // "1 cup plus 2 tablespoons (135g)": the 135g covers everything so far.
      const stated = [...(perPart.find((p) => p.length) ?? []), ...trailing];
      const covered = beforeTail >= 0 ? parts.slice(0, beforeTail + 1) : parts;
      const coveredBase = covered.reduce((sum, m) => sum + baseAmount(m), 0);
      const totalBase = parts.reduce((sum, m) => sum + baseAmount(m), 0);
      result.alternates = stated.map((m) => scaleMeasure(m, totalBase / coveredBase));
    }
  }

  if (result.quantity != null && result.unit == null) {
    [result.substitute, rest] = takeSubstitute(rest);
  }

  // 4) Remainder is the name; split a trailing note on the first comma.
  rest = rest.replace(/^[,;:]\s*/, "").replace(/^(?:of\s+)/i, "").trim();
  // Drop any other parenthetical right after a measured amount, e.g.
  // "½ cup (1 stick) butter". Counted items keep theirs, since "1 (14 oz) can"
  // needs its size.
  if (result.unit != null) {
    rest = rest.replace(/^\([^)]*\)\s*/, "").trim();
  }
  const commaIdx = rest.indexOf(",");
  if (commaIdx >= 0) {
    result.name = rest.slice(0, commaIdx).trim() || null;
    result.note = rest.slice(commaIdx + 1).trim() || null;
  } else {
    result.name = rest || null;
  }

  return result;
}
