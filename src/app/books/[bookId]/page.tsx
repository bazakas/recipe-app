import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { getUserBooks, getBookWithRecipes } from "@/lib/data";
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
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { bookId } = await params;
  const query = queryParam((await searchParams).q);
  const [session, books, book] = await Promise.all([
    auth(),
    getUserBooks(),
    getBookWithRecipes(bookId, query),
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
              {query && `${book.recipes.length} of `}
              {book.recipeCount} {book.recipeCount === 1 ? "recipe" : "recipes"}
              {query && (
                <>
                  {" "}
                  for “{query}” ·{" "}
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
            />
          )}
        </div>

        {book.recipeCount === 0 ? (
          <EmptyLibrary bookId={bookId} canEdit={canEdit} />
        ) : book.recipes.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing in this book matches.{" "}
            <Link
              href={`/search?q=${encodeURIComponent(query)}`}
              className="text-accent hover:underline"
            >
              Search all your books
            </Link>
          </p>
        ) : (
          <RecipeLibrary
            key={query} // drop any selection when the list changes
            currentBookId={bookId}
            canEdit={canEdit}
            books={books.map((b) => ({ id: b.id, name: b.name, role: b.role }))}
            recipes={book.recipes}
          />
        )}
      </main>
    </>
  );
}
