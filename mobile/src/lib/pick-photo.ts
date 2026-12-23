import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { fitWithin } from "@/lib/photo-url";
import { request } from "~/lib/api";

/** A photo chosen on this phone and not uploaded yet. */
export type PickedPhoto = { uri: string; base64: string };

const MAX_SIDE = 1600; // as on the website

/**
 * Choose a photo from the phone, or null if they changed their mind. It's saved
 * again as a smaller JPEG, which also leaves behind where it was taken.
 */
export async function pickPhoto(): Promise<PickedPhoto | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images" });
  const photo = picked.assets?.[0];
  if (!photo) return null;

  const original = await ImageManipulator.manipulate(photo.uri).renderAsync();
  const size = fitWithin(original.width, original.height, MAX_SIDE);
  const smaller = await ImageManipulator.manipulate(original).resize(size).renderAsync();
  const { uri, base64 } = await smaller.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.85,
    base64: true,
  });
  if (!base64) throw new Error("no image data");
  return { uri, base64 };
}

/** Upload a chosen photo and return its link. */
export async function uploadPhoto(photo: PickedPhoto, token?: string): Promise<string> {
  const body = Uint8Array.from(atob(photo.base64), (ch) => ch.charCodeAt(0));
  const { url } = await request<{ url: string }>("photos", { token, body });
  return url;
}
