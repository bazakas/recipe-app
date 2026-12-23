import { NUMBER, RANGE, UNIT_ALT } from "@/lib/ingredient-parser";
import { normalizeFractionGlyphs } from "@/lib/quantity";

/**
 * Splits a line that lists several ingredients into one line each:
 *
 *   "1 tsp each cumin, coriander and paprika"
 *     -> "1 tsp cumin", "1 tsp coriander", "1 tsp paprika"
 *   "2 tsp cinnamon (plus 1/2 tsp each ginger and nutmeg (optional))"
 *     -> "2 tsp cinnamon", "1/2 tsp ginger, optional", "1/2 tsp nutmeg, optional"
 *
 * Anything that can't be split with confidence comes back unchanged.
 */

const COUNT_WORDS =
  "cans?|jars?|cloves?|bunch(?:es)?|sprigs?|stalks?|heads?|sticks?|slices?|pinch(?:es)?|dash(?:es)?|handfuls?";
const QUANTITY = `(?:${NUMBER})(?:${RANGE}(?:${NUMBER}))?`;
const AMOUNT = `(?:${QUANTITY}\\s*(?:(?:${UNIT_ALT}|${COUNT_WORDS})\\b\\.?)?|an?\\s+(?:pinch|dash|handful))`;

const EACH_RE = new RegExp(`^(${AMOUNT})\\s+each\\b\\s*:?\\s*(?:of\\s+)?(.+)$`, "i");
const PLUS_ONE_RE = new RegExp(`^(${QUANTITY}\\s*(?:${UNIT_ALT})\\b\\.?)\\s+(.+)$`, "i");
const TAIL_EACH_RE = new RegExp(`,?\\s+(?:plus|and|\\+)\\s+(${AMOUNT}\\s+each\\b.+)$`, "i");

// "(plus 2 tablespoons for dusting)" is more of the same ingredient.
const SAME_INGREDIENT_RE = /^(?:for|more|extra|additional|to|if|as|or|of)\b/i;

const CONJUNCTION = "(?:and\\s*/?\\s*or|and|or|&)";
const LAST_ITEM_RE = new RegExp(`^(.*?)(?:,\\s*|\\s+)(${CONJUNCTION})\\s+(.+)$`, "i");

// Words that need the noun from the end of the list: "red and green grapes".
const DESCRIPTIONS = new Set(
  "red green yellow orange white black brown golden purple dark light sweet hot mild smoked".split(" "),
);
const CITRUS_RE = /^(?:lemon|lime|orange|grapefruit)$/i;
const CITRUS_PART_RE = /^(?:lemon|lime|orange|grapefruit)\s+(zest|juice|peel|rind)$/i;

/** Pull parentheticals out of the text, wherever they're nested. */
function extractAsides(text: string): { main: string; asides: string[] } {
  let main = "";
  const asides: string[] = [];
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") {
      if (depth++ === 0) asides.push("");
      else asides[asides.length - 1] += ch;
    } else if (ch === ")") {
      if (depth === 0) continue; // stray bracket
      if (--depth > 0) asides[asides.length - 1] += ch;
    } else if (depth > 0) {
      asides[asides.length - 1] += ch;
    } else {
      main += ch;
    }
  }
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  return { main: clean(main), asides: asides.map(clean).filter(Boolean) };
}

/** Give "red" its noun in "red and green grapes"; null if it can't be worked out. */
function completeItems(items: string[]): string[] | null {
  const last = items[items.length - 1];
  const citrusPart = last.match(CITRUS_PART_RE)?.[1];
  if (citrusPart) {
    return items.map((item) => (CITRUS_RE.test(item) ? `${item} ${citrusPart}` : item));
  }
  const isDescription = (item: string) =>
    item.split(/\s+/).every((w) => DESCRIPTIONS.has(w.toLowerCase()));
  if (!items.some(isDescription)) return items;

  const [first, ...noun] = last.split(/\s+/);
  if (!DESCRIPTIONS.has(first.toLowerCase()) || noun.length === 0) return null;
  return items.map((item) => (isDescription(item) ? `${item} ${noun.join(" ")}` : item));
}

/** "1/2 tsp each ginger, cardamom and nutmeg (optional)" -> one line each. */
function splitEach(text: string): string[] | null {
  const { main, asides } = extractAsides(text);
  const m = main.match(EACH_RE);
  if (!m) return null;
  const amount = /^an?\s/i.test(m[1]) ? `${m[1]} of` : m[1];
  // "half and half" is one ingredient.
  const list = m[2].replace(/\bhalf and half\b/gi, "half-and-half");

  const notes: string[] = [];
  let items: string[];
  const withLast = list.match(LAST_ITEM_RE);
  if (withLast) {
    // Anything after the final item applies to all: "cumin and coriander, toasted".
    const [last, ...after] = withLast[3].split(/,\s*/);
    items = [...withLast[1].split(/,\s*/), ...last.split(new RegExp(`\\s+${CONJUNCTION}\\s+`, "i"))];
    notes.push(...after);
    if (/or$/i.test(withLast[2]) && !asides.some((a) => /\boptional\b/i.test(a))) {
      notes.push("and/or");
    }
  } else {
    items = list.split(/,\s*/);
  }
  items = items.map((i) => i.trim()).filter(Boolean);
  notes.push(...asides);

  // A second amount in the list means it isn't a plain list of names.
  if (items.length < 2 || [...items, ...notes].some((t) => /\d/.test(t))) return null;
  const complete = completeItems(items);
  if (!complete) return null;
  return complete.map((item) => [`${amount} ${item}`, ...notes].join(", "));
}

/** "1/2 tsp ginger (optional)" from inside "(plus …)". */
function splitOne(text: string): string[] | null {
  const { main, asides } = extractAsides(text);
  const m = main.match(PLUS_ONE_RE);
  if (!m || SAME_INGREDIENT_RE.test(m[2])) return null;
  if (/\d/.test(m[2]) || /\b(?:for|more|extra)\b/i.test(m[2])) return null;
  return [[main, ...asides].join(", ")];
}

/** Find a "(plus …)" group, allowing for brackets inside it. */
function findPlusGroup(line: string): { start: number; end: number; inner: string } | null {
  const open = line.match(/\s*\(\s*(?:plus|\+)\s+/i);
  if (!open) return null;
  const innerStart = open.index! + open[0].length;
  let depth = 1;
  let i = innerStart;
  for (; i < line.length && depth > 0; i++) {
    if (line[i] === "(") depth++;
    else if (line[i] === ")") depth--;
  }
  const closed = depth === 0;
  return { start: open.index!, end: i, inner: line.slice(innerStart, closed ? i - 1 : i) };
}

// Spices that are nearly always ground, so "ginger" listed with them is too.
const GROUND_SPICE_RE = /\b(?:cinnamon|nutmeg|cardamom|allspice|mace)\b/i;
const PLAIN_GINGER_RE = new RegExp(`^(${AMOUNT}\\s+(?:of\\s+)?)ginger(?=,|$)`, "i");

export function splitIngredientLine(raw: string): string[] {
  const lines = splitLine(raw);
  if (lines.length < 2 || !lines.some((l) => GROUND_SPICE_RE.test(l))) return lines;
  return lines.map((l) => l.replace(PLAIN_GINGER_RE, "$1ground ginger"));
}

function splitLine(raw: string): string[] {
  const line = normalizeFractionGlyphs(raw.trim());

  const group = findPlusGroup(line);
  if (group && group.start > 0) {
    const extra = splitEach(group.inner) ?? splitOne(group.inner);
    if (extra) {
      const main = line.slice(0, group.start) + line.slice(group.end);
      return [...splitLine(main), ...extra];
    }
    return [raw];
  }

  const whole = splitEach(line);
  if (whole) return whole;

  const tail = line.match(TAIL_EACH_RE);
  if (tail && tail.index! > 0) {
    const extra = splitEach(tail[1]);
    if (extra) return [line.slice(0, tail.index), ...extra];
  }
  return [raw];
}
