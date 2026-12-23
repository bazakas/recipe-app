"use client";

import { useFormStatus } from "react-dom";

/** Submit button that shows a search is running, however it was started. */
export function SearchButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-busy={pending}
      className="min-w-26 shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2 aria-busy:opacity-60"
    >
      {pending ? "Searching…" : "Search"}
    </button>
  );
}
