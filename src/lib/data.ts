import { prisma } from "@/lib/prisma";
import { requireUserId, getBookRole, type Role } from "@/lib/authz";
import { withWeights } from "@/lib/recipe-conversion";
import { parseIngredient } from "@/lib/ingredient-parser";
import { splitIngredientLine } from "@/lib/ingredient-split";
import { searchRecipes } from "@/lib/library-search";
import { countTags } from "@/lib/tags";

/** All books the current user belongs to, with their role and recipe counts. */
export async function getUserBooks() {
  const userId = await requireUserId();
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      book: {
        select: {
          id: true,
          name: true,
          coverImage: true,
          createdAt: true,
          _count: { select: { recipes: true, memberships: true } },
          // First recipe photo in the book — used as the card cover when the
          // owner hasn't set an explicit one.
          recipes: {
            where: { imageUrl: { not: null } },
            select: { imageUrl: true },
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
    },
  });
  return memberships.map((m) => ({
    id: m.book.id,
    name: m.book.name,
    role: m.role as Role,
    recipeCount: m.book._count.recipes,
    memberCount: m.book._count.memberships,
    coverImage: m.book.coverImage,
    fallbackImage: m.book.recipes[0]?.imageUrl ?? null,
  }));
}

const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });

/** Recipes matching a search, across every book the user belongs to. */
export async function searchAllBooks(query: string) {
  const userId = await requireUserId();
  const recipes = await prisma.recipe.findMany({
    where: { book: { memberships: { some: { userId } } } },
    select: {
      id: true,
      title: true,
      imageUrl: true,
      notes: true,
      tags: true,
      ingredients: { select: { raw: true } },
      book: { select: { name: true } },
    },
  });
  const searchable = recipes
    .map((r) => ({ ...r, ingredients: r.ingredients.map((i) => i.raw) }))
    .sort(byTitle);
  return searchRecipes(searchable, query).map(({ id, title, imageUrl, book }) => ({
    id,
    title,
    imageUrl,
    book,
  }));
}

/**
 * A book plus its recipes (cards), or null if the user can't access it. With a
 * query or a tag, only the recipes that match.
 */
export async function getBookWithRecipes(bookId: string, { query = "", tag = "" } = {}) {
  const userId = await requireUserId();
  const [role, book] = await Promise.all([
    getBookRole(userId, bookId),
    prisma.book.findUnique({
      where: { id: bookId },
      select: {
        id: true,
        name: true,
        recipes: {
          select: {
            id: true,
            title: true,
            imageUrl: true,
            totalTime: true,
            servingsText: true,
            sourceUrl: true,
            notes: true,
            tags: true,
            ingredients: { select: { raw: true } },
          },
        },
      },
    }),
  ]);
  if (!role || !book) return null;

  // Alphabetical by title, case-insensitive (localeCompare is reliable across
  // SQLite/Postgres, unlike a DB-level ORDER BY on SQLite which is case-sensitive).
  const all = book.recipes
    .map((r) => ({ ...r, ingredients: r.ingredients.map((i) => i.raw) }))
    .sort(byTitle);
  // Only what the cards show; the rest was for searching.
  const tagged = tag ? all.filter((r) => r.tags.includes(tag)) : all;
  const recipes = searchRecipes(tagged, query).map((r) => ({
    id: r.id,
    title: r.title,
    imageUrl: r.imageUrl,
    totalTime: r.totalTime,
    servingsText: r.servingsText,
    ingredientCount: r.ingredients.length,
  }));
  return { id: book.id, name: book.name, recipes, recipeCount: all.length, tags: countTags(all), role };
}

/** Tags used in any of the user's books, most used first. */
export async function getUserTags() {
  const userId = await requireUserId();
  return countTags(
    await prisma.recipe.findMany({
      where: { book: { memberships: { some: { userId } } }, tags: { isEmpty: false } },
      select: { tags: true },
    }),
  );
}

/** A single recipe with ingredients annotated with grams-per-cup, or null. */
export async function getRecipeForUser(recipeId: string) {
  const userId = await requireUserId();
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    include: {
      ingredients: { orderBy: { order: "asc" } },
      addedBy: { select: { name: true, email: true } },
      book: { select: { id: true, name: true } },
    },
  });
  if (!recipe) return null;

  const role = await getBookRole(userId, recipe.bookId);
  if (!role) return null;

  // Parse from the original text rather than the stored columns, so recipes
  // saved before a parser improvement benefit from it too.
  // One line can list several ingredients, so it may become several rows.
  const lines = recipe.ingredients.flatMap((ing) =>
    splitIngredientLine(ing.raw).map((text, i) => ({ id: `${ing.id}-${i}`, text })),
  );
  const converted = await withWeights(
    userId,
    lines.map((l) => parseIngredient(l.text)),
  );
  const ingredients = lines.map((l, i) => ({ id: l.id, ...converted[i] }));

  return {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    imageUrl: recipe.imageUrl,
    sourceUrl: recipe.sourceUrl,
    modified: recipe.modified,
    servings: recipe.servings,
    servingsText: recipe.servingsText,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    totalTime: recipe.totalTime,
    instructions: (recipe.instructions as string[]) ?? [],
    notes: recipe.notes,
    tags: recipe.tags,
    addedBy: recipe.addedBy,
    book: recipe.book,
    role,
    ingredients,
    // The lines as entered, for editing; `ingredients` may split them up.
    ingredientLines: recipe.ingredients.map((i) => i.raw),
  };
}

/** Members of a book (for the share panel), or null if no access. */
export async function getBookMembers(bookId: string) {
  const userId = await requireUserId();
  const role = await getBookRole(userId, bookId);
  if (!role) return null;

  const [members, shareLinks] = await Promise.all([
    prisma.membership.findMany({
      where: { bookId },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    role === "owner"
      ? prisma.shareLink.findMany({
          where: { bookId, revoked: false },
          orderBy: { createdAt: "desc" },
          select: { id: true, token: true, role: true, createdAt: true, expiresAt: true },
        })
      : Promise.resolve([]),
  ]);

  return { role, viewerId: userId, members, shareLinks };
}

export async function getCustomWeights() {
  const userId = await requireUserId();
  return prisma.customWeight.findMany({
    where: { userId },
    orderBy: { name: "asc" },
  });
}

export async function getAccountProfile() {
  const userId = await requireUserId();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, image: true, passwordHash: true },
  });
  if (!user) return null;
  return {
    name: user.name ?? "",
    email: user.email,
    image: user.image ?? "",
    hasPassword: Boolean(user.passwordHash),
  };
}
