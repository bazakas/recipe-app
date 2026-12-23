import { NextResponse } from "next/server";
import type { AppError } from "@/lib/app-api-types";
import { bearerToken, userIdFromAppToken } from "@/lib/app-session";

/** Helpers for the /api/mobile routes, which the phone app calls. */

export function appError(error: string, status: number): NextResponse<AppError> {
  return NextResponse.json({ error }, { status });
}

/**
 * Runs a route for a signed-in app user, or answers 401. The data loaders and
 * actions check permissions themselves; this keeps them from redirecting the
 * app to the website's sign-in page.
 */
export function forAppUser<Ctx, T>(
  handler: (req: Request, ctx: Ctx, userId: string) => Promise<NextResponse<T | AppError>>,
) {
  return async (req: Request, ctx: Ctx): Promise<NextResponse<T | AppError>> => {
    const token = bearerToken(req.headers);
    const userId = token ? await userIdFromAppToken(token) : null;
    if (!userId) return appError("Please sign in again.", 401);
    return handler(req, ctx, userId);
  };
}

/** The request's JSON object, or an empty one if it isn't valid. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}
