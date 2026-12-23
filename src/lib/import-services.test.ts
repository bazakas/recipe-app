import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ undiciFetch: vi.fn(), create: vi.fn() }));
vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: mocks.undiciFetch }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: mocks.create };
  },
}));

import { extractRecipeWithAI } from "@/lib/ai-extract";
import { searchRecipes, SearchNotConfiguredError } from "@/lib/recipe-search";
import { BlockedUrlError, fetchPublicPage } from "@/lib/safe-fetch";

beforeEach(() => {
  mocks.undiciFetch.mockReset();
  mocks.create.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

describe("fetching a page", () => {
  const get = () => fetchPublicPage("https://example.com/a", {});

  it("follows redirects, relative ones too", async () => {
    mocks.undiciFetch.mockResolvedValueOnce(redirect("/b")).mockResolvedValueOnce(new Response("hi"));
    expect(await get()).toEqual({ ok: true, status: 200, html: "hi" });
    expect(String(mocks.undiciFetch.mock.calls[1][0])).toBe("https://example.com/b");
  });

  it.each(["http://127.0.0.1/", "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "http://[::1]/"])(
    "won't be redirected to %s",
    async (location) => {
      mocks.undiciFetch.mockResolvedValueOnce(redirect(location));
      await expect(get()).rejects.toThrow(BlockedUrlError);
      expect(mocks.undiciFetch).toHaveBeenCalledTimes(1);
    },
  );

  it("gives up on endless redirects and huge pages", async () => {
    mocks.undiciFetch.mockImplementation(async () => redirect("/again"));
    await expect(get()).rejects.toThrow("Too many redirects");
    mocks.undiciFetch.mockResolvedValue(new Response(new Uint8Array(11 * 1024 * 1024)));
    await expect(get()).rejects.toThrow("too large");
  });

  it("reports an error page without reading it", async () => {
    mocks.undiciFetch.mockResolvedValue(new Response("blocked", { status: 403 }));
    expect(await get()).toEqual({ ok: false, status: 403, html: "" });
  });

  it.fails("KNOWN BUG: reads pages that aren't UTF-8", async () => {
    mocks.undiciFetch.mockResolvedValue(
      new Response(new Uint8Array([0xbd, 0x20, 0x63, 0x75, 0x70]), {
        headers: { "content-type": "text/html; charset=iso-8859-1" },
      }),
    );
    expect((await get()).html).toBe("½ cup");
  });
});

describe("reading a recipe with AI", () => {
  const html = `<html><meta property="og:image" content="https://example.com/p.jpg"><nav>Menu</nav>
    <article>${"Whisk the eggs and fry them gently. ".repeat(5)}<script>secret()</script></article></html>`;
  const answer = (recipe: object) => ({ content: [{ type: "text", text: JSON.stringify(recipe) }] });
  const found = {
    isRecipe: true, title: "Eggs", servings: "Serves 2", prepTime: "", cookTime: "5 min", totalTime: "",
    ingredients: ["2 eggs", ""], instructions: ["Whisk.", "Fry."],
  };

  it("is off without a key, and for pages with almost no text", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await extractRecipeWithAI(html, "https://example.com")).toBeNull();
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    expect(await extractRecipeWithAI("<p>Hi</p>", "https://example.com")).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("sends only the article, and tidies the answer", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    mocks.create.mockResolvedValue(answer(found));
    expect(await extractRecipeWithAI(html, "https://example.com")).toMatchObject({
      title: "Eggs", servings: 2, prepTime: null, cookTime: "5 min",
      ingredients: ["2 eggs"], instructions: ["Whisk.", "Fry."], imageUrl: "https://example.com/p.jpg",
    });
    const sent = mocks.create.mock.calls[0][0].messages[0].content;
    expect(sent).toContain("Whisk the eggs");
    expect(sent).not.toMatch(/Menu|secret/);
  });

  it("gives nothing when it isn't a recipe or the answer is unusable", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.create.mockResolvedValueOnce(answer({ ...found, isRecipe: false }));
    mocks.create.mockResolvedValueOnce({ content: [{ type: "text", text: '{"isRecipe": tr' }] });
    mocks.create.mockRejectedValueOnce(new Error("overloaded"));
    for (let i = 0; i < 3; i++) expect(await extractRecipeWithAI(html, "https://example.com")).toBeNull();
  });
});

describe("searching the web", () => {
  it("needs a key", async () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    await expect(searchRecipes("cake")).rejects.toThrow(SearchNotConfiguredError);
  });

  it("asks for recipes and drops results without a link or title", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test");
    const fetch = vi.fn(async (..._: [string, RequestInit]) =>
      Response.json({
        results: [{ title: " Cake ", url: "https://www.example.com/cake", content: "Yum" }, { title: "No link" }],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await searchRecipes("cake")).toEqual([
      { title: "Cake", url: "https://www.example.com/cake", description: "Yum", source: "example.com", thumbnail: null },
    ]);
    await searchRecipes("cake recipes");
    expect(fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).query)).toEqual([
      "cake recipe",
      "cake recipes",
    ]);
  });
});
