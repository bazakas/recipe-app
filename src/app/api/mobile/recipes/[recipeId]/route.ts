import { NextResponse } from "next/server";
import { appError, forAppUser } from "@/lib/app-api";
import type { AppRecipe } from "@/lib/app-api-types";
import { getRecipeForUser } from "@/lib/data";

export const GET = forAppUser<RouteContext<"/api/mobile/recipes/[recipeId]">, AppRecipe>(
  async (_req, ctx) => {
    const { recipeId } = await ctx.params;
    const recipe = await getRecipeForUser(recipeId);
    return recipe ? NextResponse.json(recipe) : appError("That recipe isn't available.", 404);
  },
);
