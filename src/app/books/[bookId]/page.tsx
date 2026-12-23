import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/authz";
import { getUserBooks, getUserTags, getBookWithRecipes } from "@/lib/data";
import { queryParam } from "@/lib/library-search";
import { AppHeader } from "@/components/AppHeader";
import { RecipeLibrary } from "@/components/RecipeLibrary";
import { EmptyLibrary } from "@/components/EmptyLibrary";
import { RecipeSearchBox } from "@/components/RecipeSearchBox";

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ q?: string | string[]; tag?: string | string[] }>;
}) {
  const { bookId } = await params;
  const { q, tag: tagParam } = await searchParams;
  const query = queryParam(q);
  const tag = queryParam(tagParam);
  const filtered = Boolean(query || tag);
  const [session, books, tagSuggestions, book] = await Promise.all([
    getSession(),
    getUserBooks(),
    getUserTags(),
    getBookWithRecipes(bookId, { query, tag }),
  ]);
  if (!book) notFound();

  const userLabel = session?.user?.name || session?.user?.email || "You";
  const canEdit = book.role !== "viewer";

  return (
    <>
      <AppHeader books={books} activeBookId={bookId} userLabel={userLabel} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-title text-3xl">{book.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {filtered && `${book.recipes.length} of `}
              {book.recipeCount} {book.recipeCount === 1 ? "recipe" : "recipes"}
              {filtered && (
                <>
                  {tag && ` tagged “${tag}”`}
                  {query && ` for “${query}”`} ·{" "}
                  <Link href={`/books/${bookId}`} className="text-accent hover:underline">
                    Clear
                  </Link>
                </>
              )}
            </p>
          </div>
          {book.recipeCount > 0 && (
            <RecipeSearchBox
              action={`/books/${bookId}`}
              label={`Search ${book.name}`}
              query={query}
              tag={tag}
            />
          )}
          {book.tags.length > 0 && (
            <nav aria-label="Filter by tag" className="flex w-full flex-wrap gap-1.5">
              {book.tags.map((t) => {
                const params = new URLSearchParams();
                if (query) params.set("q", query);
                if (t !== tag) params.set("tag", t); // tap again to clear
                return (
                  <Link
                    key={t}
                    href={`/books/${bookId}${params.size ? `?${params}` : ""}`}
                    aria-current={t === tag ? "true" : undefined}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      t === tag
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-line bg-surface text-muted hover:bg-surface-2"
                    }`}
                  >
                    {t}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {book.recipeCount === 0 ? (
          <EmptyLibrary bookId={bookId} canEdit={canEdit} />
        ) : book.recipes.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing in this book matches.{" "}
            {query && (
              <Link
                href={`/search?q=${encodeURIComponent(query)}`}
                className="text-accent hover:underline"
              >
                Search all your books
              </Link>
            )}
          </p>
        ) : (
          <RecipeLibrary
            key={`${tag}/${query}`} // drop any selection when the list changes
            currentBookId={bookId}
            canEdit={canEdit}
            tagSuggestions={tagSuggestions}
            books={books.map((b) => ({ id: b.id, name: b.name, role: b.role }))}
            recipes={book.recipes}
          />
        )}
      </main>
    </>
  );
}
