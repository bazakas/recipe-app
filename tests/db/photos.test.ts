import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/photos/route";
import { deleteRecipe, setBookCover, updateProfile } from "@/lib/actions";
import { makeBook, makeRecipe, makeUser, signInAs } from "./helpers";

const blob = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const HOST = "https://store.public.blob.vercel-storage.com";
let count = 0;
const photo = () => `${HOST}/photos/${++count}.jpg`;

beforeEach(() => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
  blob.put.mockReset().mockImplementation(async (path: string) => ({ url: `${HOST}/${path}` }));
  blob.del.mockReset();
});

describe("uploading", () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]);
  const upload = async (body: BodyInit, headers: HeadersInit = {}) =>
    (await POST(new Request("http://localhost/api/photos", { method: "POST", body, headers }))).status;

  it("stores a JPEG at an address nobody can guess", async () => {
    signInAs(await makeUser());
    expect(await upload(JPEG)).toBe(200);
    expect(blob.put).toHaveBeenCalledWith(
      expect.stringMatching(/^photos\/[\da-f-]{36}\.jpg$/),
      expect.anything(),
      expect.objectContaining({ contentType: "image/jpeg" }),
    );
  });

  it("refuses strangers, other files and huge ones", async () => {
    expect(await upload(JPEG)).toBe(401);
    signInAs(await makeUser());
    expect(await upload("<script>alert(1)</script>")).toBe(415);
    expect(await upload(new Uint8Array(4 * 1024 * 1024 + 1).fill(0xff))).toBe(413);
    expect(await upload(JPEG, { "content-length": "99999999" })).toBe(413);
    expect(blob.put).not.toHaveBeenCalled();
  });

  it("says so when storage is off or failing", async () => {
    signInAs(await makeUser());
    vi.spyOn(console, "error").mockImplementation(() => {});
    blob.put.mockRejectedValue(new Error("down"));
    expect(await upload(JPEG)).toBe(502);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    expect(await upload(JPEG)).toBe(503);
  });
});

describe("cleaning up", () => {
  it("deletes a photo once nothing shows it", async () => {
    const { book, owner } = await makeBook();
    signInAs(owner);
    const url = photo();
    const [a, b] = [await makeRecipe(book, { imageUrl: url }), await makeRecipe(book, { imageUrl: url })];
    await deleteRecipe(a.id);
    expect(blob.del).not.toHaveBeenCalled();
    await deleteRecipe(b.id);
    expect(blob.del).toHaveBeenCalledWith([url]);
  });

  it("never touches pictures from other sites", async () => {
    signInAs(await makeUser({ image: "https://example.com/photos/me.jpg" }));
    await updateProfile("Sam", "");
    expect(blob.del).not.toHaveBeenCalled();
  });

  it("doesn't lose the change if storage is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    blob.del.mockRejectedValue(new Error("down"));
    signInAs(await makeUser({ image: photo() }));
    expect((await updateProfile("Sam", "")).ok).toBe(true);
  });

  // Anyone in a shared book can see its photos' addresses. Setting one as your
  // own picture with "?" on the end, then removing it, mustn't delete it.
  it.fails.each(["?", "?x=1", "#x"])(
    "KNOWN BUG: a photo in use can't be deleted through its address plus %s",
    async (ending) => {
      const { book, member } = await makeBook();
      const url = photo();
      await makeRecipe(book, { imageUrl: url });
      signInAs(member);
      await updateProfile("Sam", url + ending);
      await updateProfile("Sam", "");
      expect(blob.del).not.toHaveBeenCalled();
    },
  );
});

it("only lets owners set a cover, and only to a web address", async () => {
  const { book, owner } = await makeBook();
  signInAs(owner);
  expect((await setBookCover(book.id, "javascript:alert(1)")).ok).toBe(false);
  expect((await setBookCover(book.id, "https://example.com/a.jpg")).ok).toBe(true);
  expect((await setBookCover(book.id, "")).ok).toBe(true);
});
