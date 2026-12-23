import { NextResponse } from "next/server";
import { appError, forAppUser } from "@/lib/app-api";
import type { AppBookRecipes } from "@/lib/app-api-types";
import { getBookWithRecipes } from "@/lib/data";

/** A book's recipes, optionally only those matching ?q= and ?tag=. */
export const GET = forAppUser<RouteContext<"/api/mobile/books/[bookId]">, AppBookRecipes>(
  async (req, ctx) => {
    const { bookId } = await ctx.params;
    const params = new URL(req.url).searchParams;
    const book = await getBookWithRecipes(bookId, {
      query: params.get("q")?.trim() ?? "",
      tag: params.get("tag") ?? "",
    });
    return book ? NextResponse.json(book) : appError("That book isn't available.", 404);
  },
);
