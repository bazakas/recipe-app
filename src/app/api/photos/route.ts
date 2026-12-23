import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/authz";
import { photoUploadsEnabled, storePhoto } from "@/lib/photo-store";
import { isJpeg } from "@/lib/photo-url";

// Vercel refuses request bodies over 4.5 MB. The browser shrinks photos to well
// under this before sending them.
const MAX_BYTES = 4 * 1024 * 1024;

const TOO_LARGE = "That photo is too large.";

/** Store a photo sent as the request body and return its link. */
export async function POST(req: Request) {
  if (!(await currentUserId())) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
  if (!photoUploadsEnabled()) {
    return NextResponse.json({ error: "Photo uploads aren't set up." }, { status: 503 });
  }
  if (Number(req.headers.get("content-length")) > MAX_BYTES) {
    return NextResponse.json({ error: TOO_LARGE }, { status: 413 });
  }

  const bytes = await req.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) {
    return NextResponse.json({ error: TOO_LARGE }, { status: 413 });
  }
  if (!isJpeg(new Uint8Array(bytes))) {
    return NextResponse.json({ error: "That file isn't a photo we can use." }, { status: 415 });
  }

  try {
    return NextResponse.json({ url: await storePhoto(bytes) });
  } catch (err) {
    console.error("storing a photo failed", err);
    return NextResponse.json(
      { error: "The photo couldn't be saved. Please try again." },
      { status: 502 },
    );
  }
}
