import { NOISE, normalizeName, singular } from "@/lib/convert";
import { formatAmount, type DisplayIngredient, type UnitMode } from "@/lib/ingredient-display";
import { NUMBER, RANGE, UNIT_ALT, type Measure } from "@/lib/ingredient-parser";
import { normalizeFractionGlyphs, parseNumericAmount } from "@/lib/quantity";
import { normalizeUnit, toCups, toGrams, type CanonicalUnit } from "@/lib/units";

/**
 * Works out which ingredients each step uses, and how much of each, from the
 * wording of the recipe. A wrong amount is worse than a missing one, so
 * anything unclear is left out.
 */

type Portion =
  | { kind: "share"; share: number } // of the whole amount; 1 is all of it
  | { kind: "stated"; measure: StepMeasure; share: number | null }
  | { kind: "rest"; share: number | null }
  | { kind: "some" };

type StepMeasure = Omit<Measure, "unit"> & { unit: CanonicalUnit | null };

export type StepIngredient = { ingredient: number; portion: Portion };

// ---- Words ----------------------------------------------------------------

const set = (text: string) => new Set(text.split(" "));

// Containers and counts in front of or behind the name: "3 cloves garlic".
const COUNT_WORDS = set(
  "clove can jar tin package packet bag box carton bottle container bunch sprig stalk head stick slice piece pinch dash handful",
);

// Last words that a step often leaves off: "vanilla extract" -> "the vanilla".
const DROPPABLE = set("extract leave leaf thigh breast drumstick wing fillet floret chop loin shoulder");
const DROPPABLE_AFTER: Record<string, Set<string>> = {
  cheese: set("parmesan parmigiano cheddar mozzarella feta ricotta gruyere mascarpone pecorino"),
  powder: set("cocoa cacao"),
  chip: set("chocolate"),
  pepper: set("jalapeno serrano habanero poblano cayenne"),
  chile: set("jalapeno serrano habanero poblano"),
  chili: set("jalapeno serrano habanero poblano"),
};

// Names that are also everyday words in a method ("roll out", "leave to cool"),
// so they need another word of the ingredient's name beside them.
const WEAK_HEADS = set(
  "roll mix spray crust filling rub wrap top topping dressing juice powder sauce seasoning paste leave leaf clove seed stick chip piece spice chop season half sheet bowl",
);

// After an ingredient, these make it part of something else: "butter mixture".
const MAKES_COMPOUND = set(
  "mixture batter dough sauce cheese broth stock juice zest paste powder extract oil milk cream flour sugar butter vinegar syrup seed flake white yolk peel rind wash glaze crumb water puree noodle wrapper filling topping dressing marinade slurry base layer salt",
);

// Before an ingredient, these name a different kind of it: "powdered sugar".
const NAMES_KIND = set(
  "brown powdered confectioner icing coconut almond peanut cocoa baking lemon lime orange sesame olive vanilla rice corn bread cake wheat cream sour condensed evaporated garlic onion curry chili chile chicken beef vegetable tomato soy fish apple maple red green yellow white black bell sweet cayenne pasta cooking boiling simmering ice running salted celery mustard oat",
);

/** Plain text that's safe to match on, with "½" as "1/2" and no accents. */
function plain(text: string): string {
  return normalizeFractionGlyphs(text)
    .replace(/⁄/g, "/")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bhalf[\s-]+(?:and|&|n)[\s-]+half\b/gi, "halfandhalf");
}

type Token = { word: string; start: number; end: number };

function tokenize(text: string): Token[] {
  return [...text.matchAll(/[a-z]+(?:['’][a-z]+)*['’]?/gi)].map((m) => ({
    word: singular(m[0].toLowerCase().replace(/['’]/g, "")),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

// ---- Finding ingredients in a step ------------------------------------------

type Candidate = { ingredient: number; key: string[]; described: Set<string> };

/** An ingredient's name, minus asides like "(see note)". */
function displayName(ing: DisplayIngredient): string {
  const name = ing.name ?? ing.raw;
  // "1 teaspoon peeled, grated fresh ginger" splits at the wrong comma.
  const whole = ing.note && !identify(name).length ? `${name}, ${ing.note}` : name;
  // A comma inside brackets cuts them short, so the closing one may be missing.
  return whole.replace(/(?<=\w)\s+\([^)]*(?:\)|$)/g, "").replace(/\*+$/, "").trim();
}

/** The words that identify an ingredient, ending with what it is. */
function identify(name: string): string[] {
  return normalizeName(plain(name))
    .split(" ")
    .filter((w) => w.length > 1 && !COUNT_WORDS.has(w));
}

/** The ways a recipe might name one ingredient. */
function keysFor(ing: DisplayIngredient): string[][] {
  const name = identify(ing.name ?? "").length ? displayName(ing) : (ing.note ?? "");
  const [first, second] = name.split(/\s+or\s+(?:an?\s+)?/i).map(identify);
  const keys: string[][] = [];
  if (second?.length) {
    // "Dark or light brown sugar" is two sugars; "butter or margarine" isn't
    // two margarines.
    const describesSecond =
      first.length === 1 && second.length > 1 && (NAMES_KIND.has(first[0]) || /^(?:dark|light)$/.test(first[0]));
    keys.push(describesSecond ? [...first, second[second.length - 1]] : first, second);
  } else {
    keys.push(first);
  }
  return keys
    .filter((key) => key.length)
    .flatMap((key) => {
      const last = key[key.length - 1];
      const before = key[key.length - 2];
      return before && (DROPPABLE.has(last) || DROPPABLE_AFTER[last]?.has(before))
        ? [key, key.slice(0, -1)]
        : [key];
    });
}

/** The ways a step might name each ingredient that has an amount. */
function buildCandidates(ingredients: DisplayIngredient[]): Candidate[] {
  return ingredients.flatMap((ing, ingredient) => {
    if (ing.quantity == null || !ing.name) return [];
    const described = new Set(tokenize(plain(ing.raw)).map((t) => t.word));
    return keysFor(ing).map((key) => ({ ingredient, key, described }));
  });
}

type Mention = { ingredient: number; start: number; end: number };

function findMentions(text: string, candidates: Candidate[]): Mention[] {
  const tokens = tokenize(text);
  const adjacent = (i: number) =>
    i >= 0 && i + 1 < tokens.length && /^[\s-]+$/.test(text.slice(tokens[i].end, tokens[i + 1].start));

  const found: Mention[] = [];
  tokens.forEach((token, i) => {
    let best: { candidate: Candidate; first: number; matched: number; full: boolean } | null = null;
    let tied: number[] = [];
    const afterSalt = /\bsalt\s+(?:and|&|\+)\s+(?:[a-z-]+\s+){0,3}$/i.test(text.slice(0, token.start));

    for (const candidate of candidates) {
      const { key, described } = candidate;
      if (key[key.length - 1] !== token.word) continue;
      // "Salt and pepper" never means a bell pepper.
      if (token.word === "pepper" && afterSalt && key.length > 1 && !/black|white|ground/.test(key.join(" ")))
        continue;

      // Nor does a plain "onion" mean green ones; those need the "green".
      const needsKind = token.word === "onion" && (key.includes("green") || key.includes("spring"));

      // Count the words in front that belong to the ingredient's name.
      let first = i;
      const matched = new Set<string>();
      for (let j = i - 1; adjacent(j); j--) {
        const word = tokens[j].word;
        if (key.slice(0, -1).includes(word)) {
          matched.add(word);
          first = j;
        } else if (!NOISE.has(word) || /^(?:a|an|and|of|the|to)$/.test(word)) break;
      }
      if ((needsKind || WEAK_HEADS.has(token.word)) && matched.size === 0) continue;

      const previous = adjacent(first - 1) ? tokens[first - 1].word : null;
      if (previous && NAMES_KIND.has(previous) && !described.has(previous)) continue;
      const next = adjacent(i) ? tokens[i + 1].word : null;
      // "1 lemon, juiced" is what "lemon juice" means.
      if (next && MAKES_COMPOUND.has(next) && !(/^(?:juice|zest)$/.test(next) && [...described].some((w) => w.startsWith(next)))) continue;

      const full = matched.size === key.length - 1;
      const better =
        !best || matched.size > best.matched || (matched.size === best.matched && full && !best.full);
      if (better) {
        best = { candidate, first, matched: matched.size, full };
        tied = [];
      } else if (
        best &&
        matched.size === best.matched &&
        full === best.full &&
        candidate.ingredient !== best.candidate.ingredient
      ) {
        tied.push(candidate.ingredient);
      }
    }

    if (!best) return;
    const start = tokens[best.first].start;
    if (isSomethingElse(text, start, token)) return;
    // Two flours and a step that only says "flour": don't guess. "Both flours"
    // is clear, though.
    const both = tied.length === 1 && /\bboth\s+(?:of\s+)?(?:the\s+)?$/i.test(text.slice(0, start));
    if (tied.length && !both) return;
    for (const ingredient of [best.candidate.ingredient, ...tied]) {
      found.push({ ingredient, start, end: token.end });
    }
  });

  // "Lemon" inside "lemon juice" is part of the longer name.
  return found.filter(
    (m) =>
      !found.some((o) => o !== m && o.start <= m.start && o.end >= m.end && o.end - o.start > m.end - m.start),
  );
}

const CAN_BE_VERBS = set("butter flour oil salt pepper sugar cream water ice zest juice egg");

/** Wording where the ingredient's name isn't an instruction to use it. */
function isSomethingElse(text: string, start: number, token: Token): boolean {
  const before = text.slice(0, start);
  const after = text.slice(token.end);
  // "Butter a pan", "butter and flour the tin", "cream together".
  const startsClause = /(?:^|[.;:,(]|\b(?:then|and|lightly|generously|well))\s*$/i.test(before);
  if (
    startsClause &&
    CAN_BE_VERBS.has(token.word) &&
    /^\s+(?:(?:and|&)\s+[a-z]+\s+)?(?:a|an|the|your|two|both|each|together|\d+)\b/i.test(after)
  )
    return true;
  // "Do not add the chocolate chips yet".
  if (/\b(?:do not|don['’]?t|never|avoid)\s+(?:[a-z-]+\s+){0,4}$/i.test(before)) return true;
  // "Everything except the butter".
  if (/\b(?:except|without|but not|reserved|no)\s+(?:for\s+)?(?:the\s+)?(?:[a-z-]+\s+)?$/i.test(before)) return true;
  // "A large pot of water" is for boiling, not the water in the list.
  return (
    token.word === "water" &&
    /\b(?:pot|pan|saucepan|kettle|bath|oven|bowl)\s+(?:full\s+)?(?:of|with)\s+(?:[a-z-]+\s+)*$/i.test(before)
  );
}

// ---- How much of it ---------------------------------------------------------

const ADJECTIVES = `(?:(?:${[...NOISE].filter((w) => !/^(?:a|an|and|of|the|to)$/.test(w)).join("|")})\\s+)*`;
const OF_THE = `\\s+(?:of\\s+)?(?:(?:the|your)\\s+)?${ADJECTIVES}$`;

const STATED_RE = new RegExp(
  `(?<![\\d/.])(${NUMBER})(?:${RANGE}(${NUMBER}))?\\s*-?\\s*(${UNIT_ALT})\\b\\.?(?:\\s*\\([^)]*\\))?${OF_THE}`,
  "i",
);
const COUNT_RE = new RegExp(`(?<![\\d/.-])(${NUMBER}|\\b(?:one|two|three|four|five|six))${OF_THE}`, "i");
const SHARE_RE = new RegExp(
  `\\b(half|(?:a|one)[ -]half|1/2|(?:a|one)[ -]third|1/3|two[ -]thirds|2/3|(?:a|one)[ -](?:quarter|fourth)|1/4|three[ -](?:quarters|fourths)|3/4)\\s+(?:of\\s+(?:the|your)|of|the|your)\\s+${ADJECTIVES}$`,
  "i",
);
const REST_RE = new RegExp(
  `\\b(?:(?:remaining|leftover|other half of)|(?:rest|remainder) of)\\s+(?:the\\s+)?${ADJECTIVES}$`,
  "i",
);
const SOME_RE = new RegExp(
  `\\b(?:(?:pinch|dash|splash|drizzle|knob|bit|handful|sprinkle|sprinkling|touch|spoonful|most|few|couple)\\s+of|a little|some|a few|most)\\s+(?:of\\s+)?(?:the\\s+)?${ADJECTIVES}$`,
  "i",
);
const ALL_BUT_RE = /\ball but\s+(?:about\s+)?$/i;
const GREASING_RE = /\b(?:grease|butter|dust|line|coat|brush|oil)\b[^.;]*\bwith\s+(?:[a-z-]+\s+){0,2}$/i;

const COUNT_NAMES: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

function shareNamed(text: string): number {
  if (/quarter|fourth|\/4/i.test(text)) return /three|3\//i.test(text) ? 3 / 4 : 1 / 4;
  if (/third|\/3/i.test(text)) return /two|2\//i.test(text) ? 2 / 3 : 1 / 3;
  return 1 / 2;
}

/** What fraction of the ingredient a measure is, or null if they don't compare. */
function shareOf(measure: StepMeasure, ing: DisplayIngredient): number | null {
  if (measure.quantityMax != null || ing.quantityMax != null) return null;
  if (measure.unit == null)
    return ing.unit == null && ing.quantity ? measure.quantity / ing.quantity : null;
  const unit = measure.unit;
  const convert = toCups(1, unit) != null ? toCups : toGrams;
  const amount = convert(measure.quantity, unit)!;

  let total: number | null = 0;
  for (const part of [{ quantity: ing.quantity!, unit: ing.unit }, ...ing.plus]) {
    const size: number | null = part.unit ? convert(part.quantity, part.unit) : null;
    total = total != null && size != null ? total + size : null;
  }
  if (!total) {
    const same = ing.alternates.find((m) => m.quantityMax == null && convert(m.quantity, m.unit) != null);
    total = same ? convert(same.quantity, same.unit) : null;
  }
  return total ? amount / total : null;
}

type Reading = Portion | { kind: "plain" } | { kind: "greasing" } | null;

/** How much of the ingredient the words in front of it ask for. */
function readPortion(before: string, ing: DisplayIngredient): Reading {
  const stated = before.match(STATED_RE);
  const count = !stated && ing.unit == null ? before.match(COUNT_RE) : null;
  if (stated || count) {
    const [quantity, quantityMax, unit] = stated
      ? [parseNumericAmount(stated[1]), stated[2] ? parseNumericAmount(stated[2]) : null, normalizeUnit(stated[3])]
      : [COUNT_NAMES[count![1].toLowerCase()] ?? parseNumericAmount(count![1]), null, null];
    if (!quantity) return null;
    const measure = { quantity, quantityMax, unit };
    let share = shareOf(measure, ing);
    // More than the list has: it must mean something else.
    if (share != null && share > 1.03) return null;
    if (ALL_BUT_RE.test(before.slice(0, (stated ?? count)!.index))) {
      if (share == null) return { kind: "some" };
      share = 1 - share;
      return { kind: "share", share };
    }
    if (share != null && share > 0.97) return { kind: "share", share: 1 };
    return { kind: "stated", measure, share };
  }
  const share = before.match(SHARE_RE);
  if (share) return { kind: "share", share: shareNamed(share[1]) };
  if (REST_RE.test(before)) return { kind: "rest", share: null };
  if (SOME_RE.test(before)) return { kind: "some" };
  if (GREASING_RE.test(before)) return { kind: "greasing" };
  return { kind: "plain" };
}

/** The ingredients used in each step, in the order the step names them. */
export function matchStepIngredients(
  steps: string[],
  ingredients: DisplayIngredient[],
): StepIngredient[][] {
  const candidates = buildCandidates(ingredients);
  const uses = steps.flatMap((step, stepIndex) => {
    const text = plain(step);
    return findMentions(text, candidates).flatMap((m) => {
      const reading = readPortion(text.slice(0, m.start), ingredients[m.ingredient]);
      return reading ? [{ step: stepIndex, ...m, reading }] : [];
    });
  });

  const out: (StepIngredient & { start: number })[][] = steps.map(() => []);

  ingredients.forEach((ing, ingredient) => {
    let mine = uses.filter((u) => u.ingredient === ingredient);
    // Greasing the pan is a use of its own only when nothing else uses it.
    const main = mine.filter((u) => u.reading.kind !== "greasing");
    if (main.length) mine = main;

    const add = (use: (typeof mine)[number], portion: Portion) =>
      out[use.step].push({ ingredient, portion, start: use.start });

    const isPlain = (r: Reading) => r?.kind === "plain" || r?.kind === "greasing";
    const isAll = (r: Reading) => r?.kind === "share" && r.share === 1;
    const portions = mine.filter((u) => !isPlain(u.reading) && !isAll(u.reading));
    const stepsUsing = new Set(mine.map((u) => u.step));

    if (!portions.length) {
      const divided = /\bdivided\b/i.test(ing.raw);
      if (divided && stepsUsing.size > 1) {
        for (const step of stepsUsing) add(mine.find((u) => u.step === step)!, { kind: "some" });
      } else if (mine.length) {
        add(mine.find((u) => isAll(u.reading)) ?? mine[0], { kind: "share", share: 1 });
      }
      return;
    }

    // Used in parts. Keep count, so "the remaining sugar" gets an amount.
    let used: number | null = 0;
    let seenPortion = false;
    for (const use of mine) {
      const { reading } = use;
      if (reading == null) continue;
      if (isPlain(reading)) {
        // After a portion, or in the same step as one, this only refers back.
        if (seenPortion || portions.some((p) => p.step === use.step)) continue;
        if (out[use.step].some((s) => s.ingredient === ingredient)) continue;
        add(use, { kind: "some" });
        used = null;
      } else if (reading.kind === "rest") {
        const share: number | null = used != null && used > 0 && used < 0.97 ? 1 - used : null;
        add(use, { kind: "rest", share });
        seenPortion = true;
        used = null;
      } else if (reading.kind === "some") {
        add(use, reading);
        used = null;
        seenPortion = true;
      } else if (reading.kind === "share" || reading.kind === "stated") {
        const share: number | null = reading.share;
        // Adds up to more than there is, so some of this is a repeat.
        if (used != null && share != null && used + share > 1.03) continue;
        add(use, reading);
        used = used != null && share != null ? used + share : null;
        seenPortion = true;
      }
    }
  });

  return out.map((step) =>
    mergePortions(step.sort((a, b) => a.start - b.start)).map(({ ingredient, portion }) => ({
      ingredient,
      portion,
    })),
  );
}

/** Add up an ingredient used twice in one step: "half the oil… the other half". */
function mergePortions<T extends StepIngredient>(step: T[]): T[] {
  const merged: T[] = [];
  for (const use of step) {
    const i = merged.findIndex((m) => m.ingredient === use.ingredient);
    const a = i >= 0 ? merged[i].portion : null;
    const b = use.portion;
    if (a && a.kind !== "some" && b.kind !== "some" && a.share != null && b.share != null) {
      const total = a.share + b.share;
      merged[i] = { ...merged[i], portion: { kind: "share", share: total > 0.97 ? 1 : total } };
    } else {
      merged.push(use);
    }
  }
  return merged;
}

// ---- Display ----------------------------------------------------------------

/** The line of text for one ingredient under a step: "½ cup sugar". */
export function formatStepIngredient(
  { ingredient, portion }: StepIngredient,
  ingredients: DisplayIngredient[],
  factor: number,
  mode: UnitMode,
): string {
  const ing = ingredients[ingredient];
  const name = displayName(ing);
  if (portion.kind === "some") return `some of the ${formatAmount(ing, factor, mode)} ${name}`;
  if (portion.kind === "rest") {
    return portion.share == null
      ? `remaining ${name}`
      : `remaining ${formatAmount(ing, factor * portion.share, mode)} ${name}`;
  }
  if (portion.kind === "share") return `${formatAmount(ing, factor * portion.share, mode)} ${name}`;

  // Keep the step's own unit, with the recipe's own conversions cut to size.
  const { measure, share } = portion;
  const alternates =
    share == null || ing.plus.length || ing.quantity == null
      ? []
      : [
          ...(ing.unit ? [{ quantity: ing.quantity, quantityMax: null, unit: ing.unit }] : []),
          ...ing.alternates,
        ].map((m) => ({
          ...m,
          quantity: m.quantity * share,
          quantityMax: m.quantityMax != null ? m.quantityMax * share : null,
        }));
  const part = { ...ing, ...measure, raw: name, plus: [], alternates, substitute: null };
  return `${formatAmount(part, factor, mode)} ${name}`;
}
