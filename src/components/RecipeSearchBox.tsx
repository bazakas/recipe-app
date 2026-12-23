import Form from "next/form";

/** Search box that shows its results at `action`. */
export function RecipeSearchBox({
  action,
  label,
  query = "",
  tag = "",
}: {
  action: string;
  label: string;
  query?: string;
  tag?: string; // keep filtering by this tag
}) {
  return (
    <Form action={action} role="search" className="flex w-full gap-2 sm:max-w-md">
      {tag && <input type="hidden" name="tag" value={tag} />}
      <input
        key={query} // reset when the search changes from outside the box
        type="search"
        name="q"
        defaultValue={query}
        maxLength={200}
        placeholder={label}
        aria-label={label}
        className="field-input"
      />
      <button
        type="submit"
        className="shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2"
      >
        Search
      </button>
    </Form>
  );
}
