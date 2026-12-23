/** Recipe tags: short lowercase labels, typed as a comma-separated list. */

const MAX_TAGS = 20;
const MAX_LENGTH = 30;

/** "Weeknight,  dessert" -> ["weeknight", "dessert"]. */
export function parseTags(text: string): string[] {
  const tags = text
    .split(/[,\n]/)
    .map((t) => t.replace(/^[\s#]+/, "").replace(/\s+/g, " ").trim().toLowerCase())
    .map((t) => t.slice(0, MAX_LENGTH).trim())
    .filter(Boolean);
  return [...new Set(tags)].slice(0, MAX_TAGS);
}

/** Existing tags plus new ones, without repeats. */
export function mergeTags(existing: string[], added: string[]): string[] {
  return [...new Set([...existing, ...added])].slice(0, MAX_TAGS);
}

/** Every tag in use, most used first. */
export function countTags(recipes: { tags: string[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const { tags } of recipes) {
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

/** Add a tag to the typed list, or take it out if it's there. */
export function toggleTag(text: string, tag: string): string {
  const tags = parseTags(text);
  return (tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]).join(", ");
}
