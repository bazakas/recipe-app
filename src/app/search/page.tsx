import Link from "next/link";
import { getSession } from "@/lib/authz";
import { getUserBooks, searchAllBooks } from "@/lib/data";
import { queryParam } from "@/lib/library-search";
import { AppHeader } from "@/components/AppHeader";
import { RecipeSearchBox } from "@/components/RecipeSearchBox";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const query = queryParam((await searchParams).q);
  const [session, books, recipes] = await Promise.all([
    getSession(),
    getUserBooks(),
    query ? searchAllBooks(query) : [],
  ]);
  const userLabel = session?.user?.name || session?.user?.email || "You";

  return (
    <>
      <AppHeader books={books} userLabel={userLabel} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Link href="/" className="text-sm text-muted hover:text-ink">
          ← Your recipe books
        </Link>
        <h1 className="mb-4 mt-2 font-title text-3xl">Search recipes</h1>
        <RecipeSearchBox action="/search" label="Search all your recipes" query={query} />

        {query && (
          <p className="mt-4 text-sm text-muted">
            {recipes.length === 0
              ? `No recipes match “${query}”. Try fewer words.`
              : `${recipes.length} ${recipes.length === 1 ? "recipe matches" : "recipes match"} “${query}”`}
          </p>
        )}

        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link
                href={`/recipes/${r.id}`}
                className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-3 hover:bg-surface-2"
              >
                <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2 text-2xl">
                  {r.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="opacity-40">🍳</span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-title text-lg leading-snug">{r.title}</span>
                  <span className="mt-1 block truncate text-xs text-muted">{r.book.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
