import { NextResponse } from "next/server";
import { addRecipeFromUrl } from "@/lib/actions";
import { appError, forAppUser, readBody } from "@/lib/app-api";
import type { AppAddedRecipe } from "@/lib/app-api-types";

/** Add a recipe to a book from a link. */
export const POST = forAppUser<
  RouteContext<"/api/mobile/books/[bookId]/recipes">,
  AppAddedRecipe
>(async (req, ctx) => {
  const { bookId } = await ctx.params;
  const { url } = await readBody(req);
  const res = await addRecipeFromUrl(bookId, typeof url === "string" ? url : "");
  return res.ok
    ? NextResponse.json({ recipeId: res.recipeId }, { status: 201 })
    : appError(res.error, 422);
});
