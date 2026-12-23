import { fitWithin } from "@/lib/photo-url";

/** A photo chosen on this device and not uploaded yet. */
export type PickedPhoto = { blob: Blob; previewUrl: string };

/** What a photo field holds: an image link ("" for none) or a chosen photo. */
export type PhotoValue = string | PickedPhoto;

const MAX_SIDE = 1600;

/**
 * Redraw a chosen file as a smaller JPEG. Redrawing also leaves behind the
 * file's hidden data, such as where the photo was taken.
 */
export async function shrinkPhoto(file: File): Promise<PickedPhoto> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();

    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    // JPEG has no transparency, and would show it as black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("no image data");
    return { blob, previewUrl: URL.createObjectURL(blob) };
  } catch {
    throw new Error("This browser can't open that photo. Try a JPEG or PNG.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

/** Upload a chosen photo and return its link. Links are returned as they are. */
export async function uploadPhoto(photo: PhotoValue): Promise<string> {
  if (typeof photo === "string") return photo.trim();

  const failed = "The photo couldn't be uploaded. Check your connection and try again.";
  let res: Response;
  try {
    res = await fetch("/api/photos", {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: photo.blob,
    });
  } catch {
    throw new Error(failed);
  }
  const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!res.ok || !body?.url) throw new Error(body?.error ?? failed);
  return body.url;
}
