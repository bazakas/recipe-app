import AsyncStorage from "@react-native-async-storage/async-storage";
import { ImageManipulator } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { clearCache, dropCache, readCache, writeCache } from "~/lib/cache";
import { pickPhoto, uploadPhoto } from "~/lib/pick-photo";
import { fakeSite } from "./helpers";

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: { manipulate: jest.fn() },
}));

describe("saved pages", () => {
  beforeEach(() => AsyncStorage.clear());

  it("come back as they were, until dropped", async () => {
    await writeCache("books", { books: [1] });
    await expect(readCache("books")).resolves.toEqual({ books: [1] });
    await dropCache("books");
    await expect(readCache("books")).resolves.toBeNull();
  });

  it("are all cleared at once, leaving the theme alone", async () => {
    await writeCache("books", 1);
    await writeCache("recipes/r1", 2);
    await AsyncStorage.setItem("theme", "dark");
    await clearCache();
    await expect(AsyncStorage.getAllKeys()).resolves.toEqual(["theme"]);
  });

  it("don't break anything when unreadable or the phone is full", async () => {
    await AsyncStorage.setItem("page:books", "{broken");
    await expect(readCache("books")).resolves.toBeNull();
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("full"));
    await expect(writeCache("books", 1)).resolves.toBeUndefined();
  });
});

describe("photos", () => {
  const pick = jest.mocked(ImagePicker.launchImageLibraryAsync);

  function manipulator(width: number, height: number, base64: string | undefined = "/9j/") {
    const resize = jest.fn();
    const saveAsync = jest.fn(async () => ({ uri: "file:///small.jpg", base64 }));
    const context = { resize, renderAsync: async () => ({ width, height, saveAsync }) };
    resize.mockReturnValue(context);
    jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as never);
    return { resize, saveAsync };
  }

  it("are shrunk and saved again as a JPEG, which drops the location", async () => {
    pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///big.heic" }] } as never);
    const { resize, saveAsync } = manipulator(4000, 3000);
    await expect(pickPhoto()).resolves.toEqual({ uri: "file:///small.jpg", base64: "/9j/" });
    expect(resize).toHaveBeenCalledWith({ width: 1600, height: 1200 });
    expect(saveAsync).toHaveBeenCalledWith(expect.objectContaining({ format: "jpeg", base64: true }));
  });

  it("can be cancelled", async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickPhoto()).resolves.toBeNull();
  });

  it("are uploaded as bytes, with the token", async () => {
    const site = fakeSite({ "POST photos": { url: "https://example.com/p.jpg" } });
    await expect(uploadPhoto({ uri: "x", base64: "/9j/" }, "abc")).resolves.toBe("https://example.com/p.jpg");
    expect(site.calls[0]).toMatchObject({ token: "abc", body: new Uint8Array([255, 216, 255]) });
  });
});
