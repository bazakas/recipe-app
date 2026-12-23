import { NextResponse } from "next/server";
import { deleteCustomWeight } from "@/lib/actions";
import { appError, forAppUser } from "@/lib/app-api";

/** Remove one of the user's own weights. */
export const DELETE = forAppUser<RouteContext<"/api/mobile/weights/[weightId]">, { ok: true }>(
  async (_req, ctx) => {
    const { weightId } = await ctx.params;
    const res = await deleteCustomWeight(weightId);
    return res.ok ? NextResponse.json({ ok: true }) : appError(res.error, 404);
  },
);
