import { NextResponse } from "next/server";
import { updateProfile } from "@/lib/actions";
import { appError, forAppUser, readBody } from "@/lib/app-api";
import type { AppAccount } from "@/lib/app-api-types";
import { getAccountProfile } from "@/lib/data";
import { photoUploadsEnabled } from "@/lib/photo-store";

/** The user's account settings. */
export const GET = forAppUser<unknown, AppAccount>(async () => {
  const profile = await getAccountProfile();
  return profile
    ? NextResponse.json({ ...profile, canUpload: photoUploadsEnabled() })
    : appError("Please sign in again.", 401);
});

/** Save the user's name and picture. */
export const POST = forAppUser<unknown, { name: string | null; image: string | null }>(
  async (req) => {
    const { name, image } = await readBody(req);
    // Saving replaces both, so a missing one mustn't pass for "remove it".
    if (typeof name !== "string" || typeof image !== "string") {
      return appError("Your name and picture couldn't be read. Please try again.", 400);
    }
    const res = await updateProfile(name, image);
    return res.ok
      ? NextResponse.json({ name: res.name, image: res.image })
      : appError(res.error, 422);
  },
);
