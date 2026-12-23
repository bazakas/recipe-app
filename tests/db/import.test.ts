import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as parse } from "@/app/api/parse/route";
import { GET as webSearch } from "@/app/api/search/route";
import { addRecipeFromUrl } from "@/lib/actions";
import { getRecipeForUser } from "@/lib/data";
import { BlockedUrlError } from "@/lib/safe-fetch";
import { prisma } from "@/lib/prisma";
import { makeBook, makeUser, signInAs } from "./helpers";

const fetchPublicPage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/safe-fetch", async (original) => ({ ...(await original<object>()), fetchPublicPage }));

const page = (recipe: object) =>
  `<html><script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", ...recipe })}</script></html>`;
const URL_ = "https://example.com/pancakes";

beforeEach(() => {
  fetchPublicPage.mockReset().mockResolvedValue({
    ok: true,
    status: 200,
    html: page({
      name: "Pancakes",
      recipeYield: "4 servings",
      totalTime: "PT20M",
      image: "https://example.com/p.jpg",
      recipeIngredient: ["1 cup (120g) flour", "2 eggs"],
      recipeInstructions: [{ "@type": "HowToStep", text: "Whisk." }, { "@type": "HowToStep", text: "Fry." }],
    }),
  });
});

describe("adding a recipe from a link", () => {
  it("saves what the page says", async () => {
    const { book, member } = await makeBook();
    signInAs(member);
    const res = await addRecipeFromUrl(book.id, ` ${URL_} `);
    if (!res.ok) throw new Error(res.error);
    expect(await getRecipeForUser(res.recipeId)).toMatchObject({
      title: "Pancakes",
      servings: 4,
      totalTime: "20 min",
      sourceUrl: URL_,
      imageUrl: "https://example.com/p.jpg",
      instructions: ["Whisk.", "Fry."],
      ingredientLines: ["1 cup (120g) flour", "2 eggs"],
      modified: false,
    });
  });

  it("reads nothing for people who can't add to the book", async () => {
    const { book, viewer } = await makeBook();
    signInAs(viewer);
    expect((await addRecipeFromUrl(book.id, URL_)).ok).toBe(false);
    expect(fetchPublicPage).not.toHaveBeenCalled();
  });

  it("never sends a private address on to the reading service", async () => {
    const { book, owner } = await makeBook();
    signInAs(owner);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    fetchPublicPage.mockRejectedValue(new BlockedUrlError());
    expect((await addRecipeFromUrl(book.id, "http://169.254.169.254/")).ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tries the reading service when a site turns us away, but not for a missing page", async () => {
    const { book, owner } = await makeBook();
    signInAs(owner);
    const fetch = vi.fn(async () => new Response(page({ name: "Waffles", recipeIngredient: ["1 egg"] })));
    vi.stubGlobal("fetch", fetch);
    fetchPublicPage.mockResolvedValue({ ok: false, status: 403, html: "" });
    expect((await addRecipeFromUrl(book.id, URL_)).ok).toBe(true);
    fetchPublicPage.mockResolvedValue({ ok: false, status: 404, html: "" });
    expect(await addRecipeFromUrl(book.id, URL_)).toEqual({ ok: false, error: "The site returned HTTP 404." });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("explains itself when there's no recipe or the link is bad", async () => {
    const { book, owner } = await makeBook();
    signInAs(owner);
    fetchPublicPage.mockResolvedValue({ ok: true, status: 200, html: "<html><p>Hello</p></html>" });
    for (const url of [URL_, "not a link", ""]) {
      const res = await addRecipeFromUrl(book.id, url);
      expect(res).toEqual({ ok: false, error: expect.any(String) });
    }
    expect(await prisma.recipe.count({ where: { bookId: book.id } })).toBe(0);
  });

  it.fails("KNOWN BUG: a page whose recipe has no ingredients isn't saved as an empty recipe", async () => {
    const { book, owner } = await makeBook();
    signInAs(owner);
    fetchPublicPage.mockResolvedValue({ ok: true, status: 200, html: page({ name: "Members only" }) });
    expect((await addRecipeFromUrl(book.id, URL_)).ok).toBe(false);
  });
});

describe("the preview and web search routes", () => {
  const preview = (body: string) =>
    parse(new Request("http://localhost/api/parse", { method: "POST", body }));
  const search = (query: string) => webSearch(new Request(`http://localhost/api/search${query}`));

  it("need a signed-in person", async () => {
    expect((await preview("{}")).status).toBe(401);
    expect((await search("?q=cake")).status).toBe(401);
  });

  it("answer clearly", async () => {
    signInAs(await makeUser());
    expect((await preview("{")).status).toBe(400);
    expect((await preview('{"url":"nope"}')).status).toBe(400);
    const ok = await preview(JSON.stringify({ url: URL_ }));
    expect((await ok.json()).ingredients[0]).toMatchObject({ order: 0, quantity: 1, unit: "cup" });
    expect((await search("?q=")).status).toBe(400);
    expect((await search("?q=cake")).status).toBe(503); // no key set up
  });
});
