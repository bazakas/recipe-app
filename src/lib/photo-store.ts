import { del, put } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { PHOTO_FOLDER, isStoredPhoto } from "@/lib/photo-url";

/**
 * Whether photo storage is connected. Vercel sets these when a Blob store is
 * linked to the project; without one the app only offers image links.
 */
export function photoUploadsEnabled(): boolean {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

/** Store a JPEG at an unguessable address and return its link. */
export async function storePhoto(bytes: ArrayBuffer): Promise<string> {
  const blob = await put(`${PHOTO_FOLDER}/${crypto.randomUUID()}.jpg`, bytes, {
    access: "public",
    contentType: "image/jpeg",
    addRandomSuffix: true,
  });
  return blob.url;
}

/**
 * Delete uploaded photos that nothing shows any more. Call it after the change
 * that let go of them is saved. A link can be pasted into another recipe, so
 * photos still in use are kept. Failing leaves a stray file, not a broken page,
 * so it is logged rather than thrown.
 */
export async function deleteUnusedPhotos(urls: (string | null | undefined)[]): Promise<void> {
  const stored = [...new Set(urls.filter(isStoredPhoto))];
  if (stored.length === 0 || !photoUploadsEnabled()) return;

  try {
    const [recipes, books, users] = await Promise.all([
      prisma.recipe.findMany({ where: { imageUrl: { in: stored } }, select: { imageUrl: true } }),
      prisma.book.findMany({ where: { coverImage: { in: stored } }, select: { coverImage: true } }),
      prisma.user.findMany({ where: { image: { in: stored } }, select: { image: true } }),
    ]);
    const inUse = new Set([
      ...recipes.map((r) => r.imageUrl),
      ...books.map((b) => b.coverImage),
      ...users.map((u) => u.image),
    ]);
    const unused = stored.filter((url) => !inUse.has(url));
    if (unused.length > 0) await del(unused);
  } catch (err) {
    console.error("deleting unused photos failed", err);
  }
}
