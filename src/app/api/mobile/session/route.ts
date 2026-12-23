import { NextResponse } from "next/server";
import { appError, forAppUser, readBody } from "@/lib/app-api";
import type { AppSession } from "@/lib/app-api-types";
import { startAppSession } from "@/lib/app-session";
import { userFromPassword } from "@/lib/password-sign-in";

/** Sign in with an email and password. */
export async function POST(req: Request) {
  const user = await userFromPassword(await readBody(req));
  const session = user && (await startAppSession(user.id));
  if (!session) return appError("That email and password don't match. Try again.", 401);
  return NextResponse.json<AppSession>(session);
}

/** The current user, with a fresh token so people who use the app stay signed in. */
export const GET = forAppUser<unknown, AppSession>(async (_req, _ctx, userId) => {
  const session = await startAppSession(userId);
  return session ? NextResponse.json(session) : appError("Please sign in again.", 401);
});
