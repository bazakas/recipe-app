import { NextResponse } from "next/server";
import { appError, readBody } from "@/lib/app-api";
import type { AppSession } from "@/lib/app-api-types";
import { startAppSession, userIdFromSignInCode } from "@/lib/app-session";

/** Finish signing in through the website: trade the code it gave for a session. */
export async function POST(req: Request) {
  const { code, verifier } = await readBody(req);
  const userId =
    typeof code === "string" && typeof verifier === "string"
      ? await userIdFromSignInCode(code, verifier)
      : null;
  const session = userId && (await startAppSession(userId));
  if (!session) return appError("That sign-in expired. Please try again.", 401);
  return NextResponse.json<AppSession>(session);
}
