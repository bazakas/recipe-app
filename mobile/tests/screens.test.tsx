import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, waitFor, within } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";
import { book, bookPage, fakeSite, openApp, recipe, resetPhone } from "./helpers";

beforeEach(() => resetPhone());

const found = (title: string) => ({ recipes: [{ id: "r1", title, imageUrl: null, book: { name: "Family" } }] });

describe("the home screen", () => {
  it("lists books, with who shares them", async () => {
    fakeSite({ "GET books": { books: [book(), book({ id: "b2", name: "Mine", recipeCount: 1, memberCount: 3 })] } });
    const app = await openApp();
    expect(await app.findByText("2 recipes")).toBeOnTheScreen();
    expect(app.getByText("1 recipe · Shared by 3 people")).toBeOnTheScreen();
  });

  it("explains an empty list", async () => {
    fakeSite({ "GET books": { books: [] } });
    expect(await (await openApp()).findByText(/don’t have any books yet/)).toBeOnTheScreen();
  });

  it("searches once typing stops, and goes back to the books when cleared", async () => {
    const site = fakeSite({ "GET books": { books: [book()] }, "GET search?q=apple%20pie": found("Apple pie") });
    const app = await openApp();
    await app.findByText("Family");
    const search = app.getByLabelText("Search all recipes");
    await fireEvent.changeText(search, "apple");
    await fireEvent.changeText(search, "apple pie ");
    expect(await app.findByText("Apple pie")).toBeOnTheScreen();
    expect(site.calls.some((c) => c.path === "search?q=apple")).toBe(false);
    await fireEvent.changeText(search, "");
    expect(await app.findByText("2 recipes")).toBeOnTheScreen();
  });

  // The results load once when they appear and again when the screen's focus is noticed.
  it.failing("KNOWN BUG: a search asks the site only once", async () => {
    const site = fakeSite({ "GET books": { books: [book()] }, "GET search?q=apple": found("Apple pie") });
    const app = await openApp();
    await app.findByText("Family");
    await fireEvent.changeText(app.getByLabelText("Search all recipes"), "apple");
    await app.findByText("Apple pie");
    expect(site.calls.filter((c) => c.path === "search?q=apple")).toHaveLength(1);
  });

  it("shows the newest search even if an older one answers last", async () => {
    let answerFirst: ((answer: { body: unknown }) => void) | undefined;
    fakeSite({
      "GET books": { books: [book()] },
      "GET search?q=a": () => new Promise<{ body: unknown }>((resolve) => (answerFirst = resolve)),
      "GET search?q=ab": found("Newer"),
    });
    const app = await openApp();
    await app.findByText("Family");
    const search = app.getByLabelText("Search all recipes");
    await fireEvent.changeText(search, "a");
    await waitFor(() => expect(answerFirst).toBeDefined()); // the first search has gone out
    await fireEvent.changeText(search, "ab");
    await app.findByText("Newer");
    answerFirst!({ body: found("Older") });
    await new Promise((r) => setTimeout(r, 50));
    expect(app.queryByText("Older")).toBeNull();
    expect(app.getByText("Newer")).toBeOnTheScreen();
  });
});

describe("a book", () => {
  it("filters by tag, and again to clear it", async () => {
    fakeSite({
      "GET books/b1": bookPage(),
      "GET books/b1?tag=baking": bookPage({ recipes: bookPage().recipes.slice(0, 1) }),
    });
    const app = await openApp("/books/b1");
    expect(await app.findByText("Soup")).toBeOnTheScreen();
    await fireEvent.press(app.getByRole("button", { name: "baking" }));
    await waitFor(() => expect(app.queryByText("Soup")).toBeNull());
    expect(app.getByText("Bread")).toBeOnTheScreen();
    await fireEvent.press(app.getByRole("button", { name: "baking" }));
    expect(await app.findByText("Soup")).toBeOnTheScreen();
  });

  it.each([
    ["owner", true],
    ["member", true],
    ["viewer", false],
  ] as const)("offers Add to an %s: %s", async (role, canAdd) => {
    fakeSite({ "GET books/b1": bookPage({ role }) });
    const app = await openApp("/books/b1");
    await app.findByText("Bread");
    expect(app.queryByRole("button", { name: "Add" }) != null).toBe(canAdd);
  });

  it("says so when it's gone, and drops the saved copy", async () => {
    await AsyncStorage.setItem("page:books/b1", JSON.stringify(bookPage()));
    fakeSite({ "GET books/b1": () => ({ status: 404, body: { error: "That book isn't available." } }) });
    const app = await openApp("/books/b1");
    expect(await app.findByText("That book isn't available.")).toBeOnTheScreen();
    expect(app.queryByText("Bread")).toBeNull();
    await expect(AsyncStorage.getItem("page:books/b1")).resolves.toBeNull();
  });

  // The whole page, search box included, is replaced by the error.
  it.failing("KNOWN BUG: a search that can't connect can be cleared", async () => {
    const site = fakeSite({ "GET books/b1": bookPage() });
    const app = await openApp("/books/b1");
    await app.findByText("Bread");
    site.offline = true;
    await fireEvent.changeText(app.getByLabelText("Search this book"), "soup");
    await app.findByText(/Check your connection/);
    await fireEvent.changeText(app.getByLabelText("Search this book"), "");
    expect(await app.findByText("Bread")).toBeOnTheScreen();
  });
});

describe("adding a recipe", () => {
  it("sends the link and opens the new recipe", async () => {
    const site = fakeSite({
      "GET books/b1": bookPage(),
      "POST books/b1/recipes": { recipeId: "r1" },
      "GET recipes/r1": recipe(),
    });
    const app = await openApp("/books/b1");
    await fireEvent.press(await app.findByRole("button", { name: "Add" }));
    await fireEvent.changeText(await app.findByLabelText("Recipe link"), " https://example.com/bread ");
    await fireEvent.press(app.getByRole("button", { name: "Add recipe" }));
    expect(await app.findByText("Mix the flour and sugar.")).toBeOnTheScreen();
    expect(site.calls.find((c) => c.method === "POST")?.body).toEqual({ url: "https://example.com/bread" });
  });

  it("shows why a link didn't work and keeps it", async () => {
    fakeSite({
      "POST books/b1/recipes": () => ({ status: 422, body: { error: "This page doesn't have a recipe." } }),
    });
    const app = await openApp("/add?bookId=b1");
    await fireEvent.changeText(await app.findByLabelText("Recipe link"), "https://example.com");
    await fireEvent.press(app.getByRole("button", { name: "Add recipe" }));
    expect(await app.findByRole("alert")).toHaveTextContent("This page doesn't have a recipe.");
    expect(app.getByLabelText("Recipe link")).toHaveDisplayValue("https://example.com");
  });
});

describe("a recipe", () => {
  const open = async (page = recipe(), more = {}) => {
    const site = fakeSite({ "GET recipes/r1": page, ...more });
    const app = await openApp("/recipes/r1");
    await app.findByText("Bread");
    return { app, site };
  };

  it("scales amounts, steps and servings, but not temperatures", async () => {
    const { app } = await open();
    expect(app.getByText("2 cups")).toBeOnTheScreen();
    expect(app.getByText(/~4/)).toBeOnTheScreen();
    await fireEvent.press(app.getByRole("button", { name: "Scale 2×" }));
    expect(app.getByText("4 cups")).toBeOnTheScreen();
    expect(app.getByText(/~8/)).toBeOnTheScreen();
    expect(within(app.getByLabelText("Amounts for step 1")).getByText("4 cups flour")).toBeOnTheScreen();
    expect(app.getByText("Bake at 350°F.")).toBeOnTheScreen();
  });

  it("takes any scale, with a point or a comma, and ignores nonsense", async () => {
    const { app } = await open();
    const custom = app.getByLabelText("Custom scale");
    await fireEvent.changeText(custom, "2,5");
    expect(app.getByText("5 cups")).toBeOnTheScreen();
    for (const text of ["", "0", "-1", "abc", "."]) {
      await fireEvent.changeText(custom, text);
      expect(app.getByText("5 cups")).toBeOnTheScreen();
    }
    await fireEvent(custom, "blur");
    expect(custom).toHaveDisplayValue("2.5");
  });

  it("switches between grams and volume", async () => {
    const { app } = await open();
    await fireEvent.press(app.getByRole("button", { name: "Units Grams" }));
    expect(app.getByText("240 g")).toBeOnTheScreen();
    await fireEvent.press(app.getByRole("button", { name: "Units Volume" }));
    expect(app.getByText("2 cups")).toBeOnTheScreen();
  });

  it("lets them set a weight that's missing", async () => {
    const { app, site } = await open(recipe(), { "POST weights": { ok: true } });
    await fireEvent.press(app.getByRole("button", { name: "Units Grams" }));
    await fireEvent.press(app.getByRole("button", { name: "Set weight" })); // only the matcha needs one
    await fireEvent.changeText(app.getByLabelText("Grams per cup of matcha"), "90,5");
    const updated = recipe();
    updated.ingredients[2].conversion.gramsPerCup = 90.5;
    site.routes["GET recipes/r1"] = updated;
    await fireEvent.press(app.getByRole("button", { name: "Save" }));
    expect(await app.findByText("91 g")).toBeOnTheScreen();
    expect(site.calls.find((c) => c.path === "weights")?.body).toEqual({ name: "matcha", gramsPerCup: 90.5 });
  });

  it("opens the original page", async () => {
    const { app } = await open();
    await fireEvent.press(app.getByRole("link", { name: /Source/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith("https://example.com/bread");
  });

  it("still shows without a connection once it's been opened", async () => {
    await AsyncStorage.setItem("page:recipes/r1", JSON.stringify(recipe()));
    fakeSite({}).offline = true;
    const app = await openApp("/recipes/r1");
    expect(await app.findByText(/Showing the last saved copy/)).toBeOnTheScreen();
    expect(app.getByText("2 cups")).toBeOnTheScreen();
  });

  it("can be tried again when it couldn't load", async () => {
    const site = fakeSite({ "GET recipes/r1": recipe() });
    site.offline = true;
    const app = await openApp("/recipes/r1");
    const retry = await app.findByRole("button", { name: "Try again" });
    site.offline = false;
    await fireEvent.press(retry);
    expect(await app.findByText("Bread")).toBeOnTheScreen();
  });

  it("copes with one that has almost nothing in it", async () => {
    const { app } = await open(
      recipe({ servings: null, servingsText: null, prepTime: null, sourceUrl: null, notes: null, instructions: [] }, []),
    );
    expect(app.getByText("No steps were found for this recipe.")).toBeOnTheScreen();
  });
});

describe("the way home", () => {
  it("leaves the search behind", async () => {
    fakeSite({
      "GET books": { books: [book()] },
      "GET search?q=bread": found("Bread"),
      "GET recipes/r1": recipe(),
    });
    const app = await openApp();
    await app.findByText("Family");
    await fireEvent.changeText(app.getByLabelText("Search all recipes"), "bread");
    await fireEvent.press(await app.findByText("Bread"));
    await app.findByText("Mix the flour and sugar.");
    await fireEvent.press(app.getAllByRole("link", { name: "Recipe Box, home" }).at(-1)!);
    await waitFor(() => expect(app.queryByText("Mix the flour and sugar.")).toBeNull());
    expect(app.getByLabelText("Search all recipes")).toHaveDisplayValue("");
    expect(await app.findByText("2 recipes")).toBeOnTheScreen();
  });
});
