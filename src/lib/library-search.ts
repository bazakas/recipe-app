/** Searches saved recipes. (lib/recipe-search.ts searches the web.) */

export type Searchable = { title: string; notes: string | null; ingredients: string[]; tags: string[] };

/** The search text from a page's `?q=`. */
export function queryParam(q: string | string[] | undefined): string {
  return ((Array.isArray(q) ? q[0] : q) ?? "").trim().slice(0, 200);
}

function words(text: string): string[] {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f'’]/g, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Other forms of a search word, so "tomatoes" finds "tomato" and back. */
function forms(word: string): string[] {
  if (word.length < 4) return [word];
  if (word.endsWith("ies")) return [word, word.slice(0, -3) + "y"];
  if (word.endsWith("y")) return [word, word.slice(0, -1) + "ies"];
  if (/(?:o|x|ch|sh|ss)es$/.test(word)) return [word, word.slice(0, -2)];
  if (/[^su]s$/.test(word)) return [word, word.slice(0, -1)];
  return [word];
}

/**
 * The recipes that contain every word of the query, in the title, ingredients,
 * tags or notes. Words match from their start, so "rice" doesn't find "licorice".
 * Title matches come first; otherwise the order is kept.
 */
export function searchRecipes<T extends Searchable>(recipes: T[], query: string): T[] {
  const terms = words(query).map(forms);
  if (!terms.length) return recipes;
  const has = (text: string[], term: string[]) =>
    term.some((form) => text.some((word) => word.startsWith(form)));

  const inTitle: T[] = [];
  const elsewhere: T[] = [];
  for (const recipe of recipes) {
    const title = words(recipe.title);
    if (terms.every((term) => has(title, term))) {
      inTitle.push(recipe);
      continue;
    }
    const all = [...title, ...words([recipe.notes ?? "", ...recipe.tags, ...recipe.ingredients].join(" "))];
    if (terms.every((term) => has(all, term))) elsewhere.push(recipe);
  }
  return [...inTitle, ...elsewhere];
}
