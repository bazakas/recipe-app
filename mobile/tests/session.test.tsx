import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { book, fakeSite, openApp, resetPhone, SESSION } from "./helpers";

const saved = async () => JSON.parse((await SecureStore.getItemAsync("session")) ?? "null");
const books = { "GET books": { books: [book()] } };

describe("signed out", () => {
  beforeEach(() => resetPhone(null));

  it("asks for an email and password, then shows the books", async () => {
    const site = fakeSite({ ...books, "POST session": SESSION });
    const app = await openApp();
    await fireEvent.press(await app.findByRole("button", { name: "Sign in" }));
    expect(app.getByRole("alert")).toHaveTextContent("Enter your email and password.");
    expect(site.calls).toEqual([]);

    await fireEvent.changeText(app.getByLabelText("Email"), " sam@example.com ");
    await fireEvent.changeText(app.getByLabelText("Password"), " secret ");
    await fireEvent.press(app.getByRole("button", { name: "Sign in" }));
    expect(await app.findByText("Family")).toBeOnTheScreen();
    expect(site.calls[0].body).toEqual({ email: "sam@example.com", password: " secret " });
    expect(site.calls.find((c) => c.path === "books")?.token).toBe(SESSION.token);
    await expect(saved()).resolves.toEqual(SESSION);
  });

  it("shows why signing in failed and lets them try again", async () => {
    fakeSite({ "POST session": () => ({ status: 401, body: { error: "That email and password don't match." } }) });
    const app = await openApp();
    await fireEvent.changeText(await app.findByLabelText("Email"), "sam@example.com");
    await fireEvent.changeText(app.getByLabelText("Password"), "wrong");
    await fireEvent.press(app.getByRole("button", { name: "Sign in" }));
    expect(await app.findByRole("alert")).toHaveTextContent("That email and password don't match.");
    expect(app.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("stays put when the Google page is closed", async () => {
    fakeSite({});
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({ type: "cancel" } as never);
    const app = await openApp();
    await fireEvent.press(await app.findByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(app.getByRole("button", { name: "Sign in with Google" })).toBeEnabled());
    expect(app.queryByRole("alert")).toBeNull();
  });

  it("can't be skipped by opening a recipe's link", async () => {
    const site = fakeSite(books);
    const app = await openApp("/recipes/r1");
    expect(await app.findByRole("button", { name: "Sign in with Google" })).toBeOnTheScreen();
    expect(site.calls).toEqual([]);
  });
});

describe("signed in before", () => {
  beforeEach(() => resetPhone());

  it("opens straight to the books and renews the session", async () => {
    const renewed = { ...SESSION, token: "token-2" };
    fakeSite({ ...books, "GET session": renewed });
    const app = await openApp();
    expect(await app.findByText("Family")).toBeOnTheScreen();
    await waitFor(async () => expect(await saved()).toEqual(renewed));
  });

  it("stays signed in without a connection", async () => {
    fakeSite({}).offline = true;
    const app = await openApp();
    expect(await app.findByText(/Check your connection/)).toBeOnTheScreen();
    await expect(saved()).resolves.toEqual(SESSION);
  });

  it("goes back to signing in, and forgets everything, when the session has ended", async () => {
    await AsyncStorage.setItem("page:books", JSON.stringify({ books: [book()] }));
    const ended = () => ({ status: 401, body: { error: "Please sign in again." } });
    fakeSite({ "GET session": ended, "GET books": ended });
    const app = await openApp();
    expect(await app.findByRole("button", { name: "Sign in with Google" })).toBeOnTheScreen();
    await waitFor(async () => expect(await saved()).toBeNull());
    await waitFor(async () => expect(await AsyncStorage.getAllKeys()).toEqual([]));
  });

  it("signs out from settings and leaves nothing behind for the next person", async () => {
    fakeSite({
      ...books,
      "GET account": { name: "Sam", email: "sam@example.com", image: "", hasPassword: true, canUpload: false },
    });
    const app = await openApp();
    await app.findByText("Family");
    await fireEvent.press(app.getByRole("button", { name: "Account settings" }));
    await fireEvent.press(await app.findByRole("button", { name: "Sign out" }));
    expect(await app.findByRole("button", { name: "Sign in with Google" })).toBeOnTheScreen();
    await expect(saved()).resolves.toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getAllKeys()).toEqual([]));
  });

  it("isn't brought back by a renewal that finishes after signing out", async () => {
    let finish = (_: unknown) => {};
    fakeSite({
      ...books,
      "GET session": () => new Promise((resolve) => (finish = resolve as typeof finish)),
      "GET account": { name: "Sam", email: "sam@example.com", image: "", hasPassword: true, canUpload: false },
    });
    const app = await openApp("/account");
    await fireEvent.press(await app.findByRole("button", { name: "Sign out" }));
    await app.findByRole("button", { name: "Sign in with Google" });
    await act(async () => finish({ body: SESSION }));
    await expect(saved()).resolves.toBeNull();
    expect(app.getByRole("button", { name: "Sign in with Google" })).toBeOnTheScreen();
  });
});
