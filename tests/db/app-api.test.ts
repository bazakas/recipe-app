import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it } from "vitest";
import * as account from "@/app/api/mobile/account/route";
import * as password from "@/app/api/mobile/account/password/route";
import * as books from "@/app/api/mobile/books/route";
import * as book from "@/app/api/mobile/books/[bookId]/route";
import * as addRecipe from "@/app/api/mobile/books/[bookId]/recipes/route";
import * as photos from "@/app/api/mobile/photos/route";
import * as recipe from "@/app/api/mobile/recipes/[recipeId]/route";
import * as search from "@/app/api/mobile/search/route";
import * as session from "@/app/api/mobile/session/route";
import * as exchange from "@/app/api/mobile/session/exchange/route";
import * as weights from "@/app/api/mobile/weights/route";
import * as weight from "@/app/api/mobile/weights/[weightId]/route";
import { createSignInCode, startAppSession } from "@/lib/app-session";
import { prisma } from "@/lib/prisma";
import { callApp, makeBook, makeRecipe, makeUser } from "./helpers";

/**
 * Copies of the app already on phones keep calling these routes, so the shapes
 * checked here can grow but must not lose or rename anything.
 */

let shared: Awaited<ReturnType<typeof makeBook>>;
let saved: { id: string };

beforeEach(async () => {
  shared = await makeBook("Family");
  saved = await makeRecipe(shared.book, {
    title: "Bread",
    tags: ["baking"],
    servings: 4,
    ingredients: ["1 cup all-purpose flour", "1 tsp salt"],
  });
});

describe("without a valid sign-in", () => {
  const params = { bookId: "x", recipeId: "x", weightId: "x" };
  it.each([
    ["GET account", account.GET, "GET"],
    ["POST account", account.POST, "POST"],
    ["POST password", password.POST, "POST"],
    ["GET books", books.GET, "GET"],
    ["GET book", book.GET, "GET"],
    ["POST recipe", addRecipe.POST, "POST"],
    ["POST photos", photos.POST, "POST"],
    ["GET recipe", recipe.GET, "GET"],
    ["GET search", search.GET, "GET"],
    ["GET session", session.GET, "GET"],
    ["GET weights", weights.GET, "GET"],
    ["POST weights", weights.POST, "POST"],
    ["DELETE weight", weight.DELETE, "DELETE"],
  ] as const)("%s answers 401 in JSON", async (_, route, method) => {
    const call = route as unknown as Parameters<typeof callApp>[0];
    for (const token of [undefined, "nonsense"]) {
      const res = await callApp(call, { token, params, method, body: method === "POST" ? {} : undefined });
      expect(res).toEqual({ status: 401, body: { error: expect.any(String) } });
    }
  });
});

describe("signing in", () => {
  it("with a password gives a session that works", async () => {
    const user = await makeUser({ name: "Sam", passwordHash: await bcrypt.hash("password1", 4) });
    const res = await callApp(session.POST, { body: { email: user.email, password: "password1" } });
    expect(res).toEqual({
      status: 200,
      body: { token: expect.any(String), user: { id: user.id, name: "Sam", email: user.email, image: null } },
    });
    expect((await callApp(session.GET, { token: res.body.token })).body.user.id).toBe(user.id);
  });

  it.each([{ email: "x@example.com", password: "nope" }, {}, "not json", []])(
    "with %j fails politely",
    async (body) => expect((await callApp(session.POST, { body })).status).toBe(401),
  );

  it("through the website needs the app's own secret", async () => {
    const user = await makeUser();
    const verifier = "secret";
    const code = await createSignInCode(user.id, createHash("sha256").update(verifier).digest("base64url"));
    expect((await callApp(exchange.POST, { body: { code, verifier: "guess" } })).status).toBe(401);
    expect((await callApp(exchange.POST, { body: { code } })).status).toBe(401);
    expect((await callApp(exchange.POST, { body: { code, verifier } })).body.user.id).toBe(user.id);
  });

  it("stops working when the person is signed out everywhere", async () => {
    const user = await makeUser();
    const { token } = (await startAppSession(user.id))!;
    await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
    expect((await callApp(books.GET, { token })).status).toBe(401);
  });
});

describe("books and recipes", () => {
  it("lists books", async () => {
    const { body } = await callApp(books.GET, { user: shared.member });
    expect(body).toEqual({
      books: [
        {
          id: shared.book.id,
          name: "Family",
          role: "member",
          recipeCount: 1,
          memberCount: 3,
          coverImage: null,
          fallbackImage: null,
        },
      ],
    });
  });

  it("shows a book, filtered", async () => {
    const params = { bookId: shared.book.id };
    const all = await callApp(book.GET, { user: shared.viewer, params });
    expect(all.body).toEqual({
      id: shared.book.id,
      name: "Family",
      role: "viewer",
      recipeCount: 1,
      tags: ["baking"],
      recipes: [
        { id: saved.id, title: "Bread", imageUrl: null, totalTime: null, servingsText: null, ingredientCount: 2 },
      ],
    });
    for (const query of ["?q=soup", "?tag=dinner"]) {
      const res = await callApp(book.GET, { user: shared.viewer, params, query });
      expect(res.body).toMatchObject({ recipes: [], recipeCount: 1 });
    }
  });

  it("shows a recipe with what the app needs to scale and convert it", async () => {
    const res = await callApp(recipe.GET, { user: shared.member, params: { recipeId: saved.id } });
    expect(res.body).toMatchObject({
      id: saved.id,
      title: "Bread",
      servings: 4,
      instructions: ["Mix.", "Bake."],
      book: { id: shared.book.id, name: "Family" },
      role: "member",
    });
    expect(res.body.ingredients[0]).toMatchObject({
      id: expect.any(String),
      quantity: 1,
      unit: "cup",
      name: "all-purpose flour",
      conversion: { gramsPerCup: 120 },
    });
  });

  it("hides other people's books and recipes", async () => {
    const user = shared.outsider;
    expect((await callApp(book.GET, { user, params: { bookId: shared.book.id } })).status).toBe(404);
    expect((await callApp(recipe.GET, { user, params: { recipeId: saved.id } })).status).toBe(404);
    const body = { url: "https://example.com" };
    expect((await callApp(addRecipe.POST, { user, params: { bookId: shared.book.id }, body })).status).toBe(422);
    expect((await callApp(search.GET, { user, query: "?q=bread" })).body).toEqual({ recipes: [] });
  });

  it("searches, and finds nothing for an empty search", async () => {
    const user = shared.member;
    expect((await callApp(search.GET, { user, query: "?q=flour" })).body.recipes).toEqual([
      { id: saved.id, title: "Bread", imageUrl: null, book: { name: "Family" } },
    ]);
    expect((await callApp(search.GET, { user, query: "?q=+" })).body.recipes).toEqual([]);
  });
});

describe("settings", () => {
  it("shows and saves the profile", async () => {
    const user = await makeUser({ name: "Sam" });
    expect((await callApp(account.GET, { user })).body).toEqual({
      name: "Sam",
      email: user.email,
      image: "",
      hasPassword: false,
      canUpload: false,
    });
    const image = "https://example.com/me.jpg";
    expect((await callApp(account.POST, { user, body: { name: "Sam B", image } })).body).toEqual({
      name: "Sam B",
      image,
    });
    // A missing picture mustn't pass for "remove it".
    expect((await callApp(account.POST, { user, body: { name: "Sam" } })).status).toBe(400);
    expect((await callApp(account.GET, { user })).body).toMatchObject({ name: "Sam B", image });
  });

  it("changes the password", async () => {
    const user = await makeUser();
    expect((await callApp(password.POST, { user, body: { newPassword: "short" } })).status).toBe(422);
    expect((await callApp(password.POST, { user, body: { newPassword: "long enough" } })).status).toBe(200);
    expect((await callApp(account.GET, { user })).body.hasPassword).toBe(true);
  });

  it("adds, lists and removes weights", async () => {
    const user = await makeUser();
    expect((await callApp(weights.POST, { user, body: { name: "matcha", gramsPerCup: 90 } })).status).toBe(200);
    expect((await callApp(weights.POST, { user, body: { name: "x", gramsPerCup: "90" } })).status).toBe(422);
    const listed = (await callApp(weights.GET, { user })).body.weights;
    expect(listed).toEqual([{ id: expect.any(String), name: "matcha", gramsPerCup: 90 }]);
    const remove = (by: { id: string }) =>
      callApp(weight.DELETE, { user: by, params: { weightId: listed[0].id }, method: "DELETE" });
    expect((await remove(shared.outsider)).status).toBe(404);
    expect((await remove(user)).status).toBe(200);
    expect((await callApp(weights.GET, { user })).body.weights).toEqual([]);
  });
});
