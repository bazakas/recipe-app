"use client";

import { parseTags, toggleTag } from "@/lib/tags";

/** Comma-separated tags, with the ones already in use offered as buttons. */
export function TagField({
  value,
  onChange,
  suggestions,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
}) {
  const chosen = parseTags(value);
  return (
    <div className="flex flex-col gap-2">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="weeknight, dessert"
        aria-label="Tags, separated by commas"
        className="field-input"
      />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.slice(0, 20).map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={chosen.includes(tag)}
              onClick={() => onChange(toggleTag(value, tag))}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                chosen.includes(tag)
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-line bg-surface text-muted hover:bg-surface-2"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
