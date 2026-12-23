import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { fakeSite, openApp, resetPhone } from "./helpers";

const picked = { uri: "file:///small.jpg", base64: "/9j/" };
jest.mock("~/lib/pick-photo", () => ({
  ...jest.requireActual("~/lib/pick-photo"),
  pickPhoto: jest.fn(async () => picked),
}));

const account = { name: "Sam", email: "sam@example.com", image: "", hasPassword: true, canUpload: true };

beforeEach(() => resetPhone());

describe("the profile", () => {
  it("saves a new name, and the header follows", async () => {
    const site = fakeSite({ "GET account": account, "POST account": { name: "Alex", image: null } });
    const app = await openApp("/account");
    await fireEvent.changeText(await app.findByLabelText("Display name"), "Alex");
    site.routes["GET account"] = { ...account, name: "Alex" };
    await fireEvent.press(app.getByRole("button", { name: "Save profile" }));
    expect(await app.findByText("Profile saved.")).toBeOnTheScreen();
    expect(site.calls.find((c) => c.method === "POST")?.body).toEqual({ name: "Alex", image: "" });
    expect(JSON.parse((await SecureStore.getItemAsync("session"))!).user).toMatchObject({ name: "Alex" });
  });

  it("uploads a chosen photo only when saved, and only once", async () => {
    let tries = 0;
    const image = "https://store.public.blob.vercel-storage.com/photos/a.jpg";
    const site = fakeSite({
      "GET account": account,
      "POST photos": { url: image },
      "POST account": () =>
        ++tries === 1 ? { status: 500, body: { error: "Try again." } } : { body: { name: "Sam", image } },
    });
    const app = await openApp("/account");
    await fireEvent.press(await app.findByRole("button", { name: "Choose photo" }));
    await app.findByRole("button", { name: "Change photo" });
    expect(site.calls.some((c) => c.path === "photos")).toBe(false);
    await fireEvent.press(app.getByRole("button", { name: "Save profile" }));
    expect(await app.findByRole("alert")).toHaveTextContent("Try again.");
    await fireEvent.press(app.getByRole("button", { name: "Save profile" }));
    expect(await app.findByText("Profile saved.")).toBeOnTheScreen();
    expect(site.calls.filter((c) => c.path === "photos")).toHaveLength(1);
    expect(site.calls.filter((c) => c.path === "account" && c.method === "POST").at(-1)?.body).toEqual({ name: "Sam", image });
  });

  it("only offers a link when uploads are off", async () => {
    fakeSite({ "GET account": { ...account, canUpload: false } });
    const app = await openApp("/account");
    expect(await app.findByLabelText("Image link")).toBeOnTheScreen();
    expect(app.queryByRole("button", { name: "Choose photo" })).toBeNull();
  });
});

describe("the password", () => {
  it("has to be typed the same twice", async () => {
    const site = fakeSite({ "GET account": account, "POST account/password": { ok: true } });
    const app = await openApp("/account");
    await fireEvent.changeText(await app.findByLabelText("Current password"), "old password");
    await fireEvent.changeText(app.getByLabelText("New password"), "new password");
    await fireEvent.changeText(app.getByLabelText("Confirm new password"), "typo");
    const save = app.getByRole("button", { name: "Change password" });
    await fireEvent.press(save);
    expect(app.getByRole("alert")).toHaveTextContent("The new passwords don't match.");
    expect(site.calls.some((c) => c.method === "POST")).toBe(false);

    await fireEvent.changeText(app.getByLabelText("Confirm new password"), "new password");
    await fireEvent.press(save);
    expect(await app.findByText("Password updated.")).toBeOnTheScreen();
    expect(site.calls.find((c) => c.method === "POST")?.body).toEqual({
      currentPassword: "old password",
      newPassword: "new password",
    });
    expect(app.getByLabelText("New password")).toHaveDisplayValue("");
  });

  it("can be set without a current one after signing in with Google", async () => {
    fakeSite({ "GET account": { ...account, hasPassword: false } });
    const app = await openApp("/account");
    expect(await app.findByRole("button", { name: "Set password" })).toBeOnTheScreen();
    expect(app.queryByLabelText("Current password")).toBeNull();
  });
});

it("remembers the theme on the phone", async () => {
  fakeSite({ "GET account": account });
  const app = await openApp("/account");
  await fireEvent.press(await app.findByRole("button", { name: "Theme Dark" }));
  expect(app.getByRole("button", { name: "Theme Dark" })).toBeSelected();
  await expect(AsyncStorage.getItem("theme")).resolves.toBe("dark");
});

describe("custom weights", () => {
  const matcha = { id: "w1", name: "Matcha", gramsPerCup: 90.5 };

  it("are added and removed", async () => {
    const site = fakeSite({
      "GET weights": { weights: [] },
      "POST weights": { ok: true },
      "DELETE weights/w1": { ok: true },
    });
    const app = await openApp("/weights");
    expect(await app.findByText("No custom weights yet.")).toBeOnTheScreen();
    await fireEvent.changeText(app.getByLabelText("Ingredient"), "Matcha");
    await fireEvent.changeText(app.getByLabelText("Grams per cup"), "90,5");
    site.routes["GET weights"] = { weights: [matcha] };
    await fireEvent.press(app.getByRole("button", { name: "Add weight" }));
    expect(await app.findByText("90.5 g per cup")).toBeOnTheScreen();
    expect(site.calls.find((c) => c.method === "POST")?.body).toEqual({ name: "Matcha", gramsPerCup: 90.5 });

    site.routes["GET weights"] = { weights: [] };
    await fireEvent.press(app.getByRole("button", { name: "Remove Matcha" }));
    await waitFor(() => expect(app.queryByText("Matcha")).toBeNull());
  });

  it("keep what was typed when saving fails", async () => {
    fakeSite({
      "GET weights": { weights: [] },
      "POST weights": () => ({ status: 422, body: { error: "Enter grams per cup as a positive number." } }),
    });
    const app = await openApp("/weights");
    await fireEvent.changeText(await app.findByLabelText("Ingredient"), "Matcha");
    await fireEvent.changeText(app.getByLabelText("Grams per cup"), "lots");
    await fireEvent.press(app.getByRole("button", { name: "Add weight" }));
    expect(await app.findByRole("alert")).toHaveTextContent("Enter grams per cup as a positive number.");
    expect(app.getByLabelText("Ingredient")).toHaveDisplayValue("Matcha");
  });
});
