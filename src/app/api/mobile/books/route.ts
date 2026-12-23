import { NextResponse } from "next/server";
import { forAppUser } from "@/lib/app-api";
import type { AppBooks } from "@/lib/app-api-types";
import { getUserBooks } from "@/lib/data";

export const GET = forAppUser<unknown, AppBooks>(async () =>
  NextResponse.json({ books: await getUserBooks() }),
);
