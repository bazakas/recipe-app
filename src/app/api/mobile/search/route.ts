import { NextResponse } from "next/server";
import { forAppUser } from "@/lib/app-api";
import type { AppSearchResults } from "@/lib/app-api-types";
import { searchAllBooks } from "@/lib/data";

/** Recipes matching ?q= in every book the user belongs to. */
export const GET = forAppUser<unknown, AppSearchResults>(async (req) => {
  const query = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  return NextResponse.json({ recipes: query ? await searchAllBooks(query) : [] });
});
