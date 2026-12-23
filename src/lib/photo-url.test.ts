import { describe, expect, it } from "vitest";
import { fitWithin, isJpeg, isStoredPhoto } from "./photo-url";

describe("isStoredPhoto", () => {
  it("recognizes an uploaded photo", () => {
    expect(isStoredPhoto("https://abc123.public.blob.vercel-storage.com/photos/x.jpg")).toBe(true);
  });

  it.each([
    null,
    "",
    "not a link",
    "https://example.com/photos/x.jpg",
    "http://abc123.public.blob.vercel-storage.com/photos/x.jpg",
    "https://abc123.public.blob.vercel-storage.com/other/x.jpg",
    "https://public.blob.vercel-storage.com.example.com/photos/x.jpg",
    "https://example.com/?u=https://abc.public.blob.vercel-storage.com/photos/x.jpg",
  ])("rejects %s", (url) => {
    expect(isStoredPhoto(url)).toBe(false);
  });
});

describe("isJpeg", () => {
  it("goes by the bytes", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new TextEncoder().encode("<svg onload=alert(1)>"))).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });
});

describe("fitWithin", () => {
  it("shrinks the longer side and keeps the shape", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it("leaves small photos alone and never reaches zero", () => {
    expect(fitWithin(300, 200, 1600)).toEqual({ width: 300, height: 200 });
    expect(fitWithin(20000, 2, 1600)).toEqual({ width: 1600, height: 1 });
  });
});
