/** Folder in the photo store that uploads go into. */
export const PHOTO_FOLDER = "photos";

/** Whether an image link points at a photo uploaded here, not elsewhere on the web. */
export function isStoredPhoto(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname, pathname } = new URL(url);
    return (
      protocol === "https:" &&
      hostname.endsWith(".public.blob.vercel-storage.com") &&
      pathname.startsWith(`/${PHOTO_FOLDER}/`)
    );
  } catch {
    return false;
  }
}

/** Whether the bytes are a JPEG, the only format the browser sends us. */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** Scale a size down to fit a square, keeping its shape. Never scales up. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
