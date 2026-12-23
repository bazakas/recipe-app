import { NextResponse } from "next/server";
import { changePassword } from "@/lib/actions";
import { appError, forAppUser, readBody } from "@/lib/app-api";

/** Change the user's password, or set one if they only sign in with Google. */
export const POST = forAppUser<unknown, { ok: true }>(async (req) => {
  const { currentPassword, newPassword } = await readBody(req);
  const res = await changePassword(
    typeof currentPassword === "string" ? currentPassword : "",
    typeof newPassword === "string" ? newPassword : "",
  );
  return res.ok ? NextResponse.json({ ok: true }) : appError(res.error, 422);
});
