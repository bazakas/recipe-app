import AsyncStorage from "@react-native-async-storage/async-storage";
import { ExpoRoot } from "expo-router";
import { getMockContext } from "expo-router/testing-library";
import { render, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import type { AppBook, AppBookRecipes, AppRecipe, AppSession } from "@/lib/app-api-types";
import { parseIngredient } from "@/lib/ingredient-parser";

export const SESSION: AppSession = {
  token: "token-1",
  user: { id: "u1", name: "Sam", email: "sam@example.com", image: null },
};

type Answer = { status?: number; body: unknown };
export type Call = { method: string; path: string; body: unknown; token: string | null };

/**
 * A pretend website. Keys are "GET books" and so on; a function can work out its
 * answer from the call. Set `offline` to make every request fail to connect.
 */
export function fakeSite(routes: Record<string, unknown | ((call: Call) => Answer | Promise<Answer>)>) {
  const site = { routes: { "GET session": SESSION, ...routes } as typeof routes, offline: false, calls: [] as Call[] };
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    if (site.offline) throw new TypeError("Network request failed");
    const headers = init.headers as Record<string, string>;
    const call: Call = {
      method: init.method ?? "GET",
      path: String(url).split("/api/mobile/")[1],
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
      token: headers.Authorization?.replace("Bearer ", "") ?? null,
    };
    site.calls.push(call);
    const route = site.routes[`${call.method} ${call.path}`];
    const answer: Answer =
      route === undefined
        ? { status: 404, body: { error: "That isn't available." } }
        : typeof route === "function"
          ? await route(call)
          : { body: route };
    const status = answer.status ?? 200;
    return { ok: status < 400, status, json: async () => answer.body };
  }) as unknown as typeof fetch;
  return site;
}

/** Clear the phone and, unless `session` is null, sign in. */
export async function resetPhone(session: AppSession | null = SESSION) {
  await AsyncStorage.clear();
  await SecureStore.deleteItemAsync("session");
  if (session) await SecureStore.setItemAsync("session", JSON.stringify(session));
  jest.clearAllMocks();
}

/** Start the whole app at an address. */
export async function openApp(initialUrl = "/") {
  // What expo-router's renderRouter does, but it also swaps in fake timers, and
  // the app never settles on those after signing out.
  process.env.EXPO_ROUTER_IMPORT_MODE = "sync";
  await render(<ExpoRoot context={getMockContext("./src/app")} location={initialUrl} />);
  return screen;
}

export const book = (changes: Partial<AppBook> = {}): AppBook => ({
  id: "b1",
  name: "Family",
  role: "owner",
  recipeCount: 2,
  memberCount: 1,
  coverImage: null,
  fallbackImage: null,
  ...changes,
});

const card = (id: string, title: string) => ({
  id,
  title,
  imageUrl: null,
  totalTime: null,
  servingsText: null,
  ingredientCount: 2,
});

export const bookPage = (changes: Partial<AppBookRecipes> = {}): AppBookRecipes => ({
  id: "b1",
  name: "Family",
  role: "owner",
  recipes: [card("r1", "Bread"), card("r2", "Soup")],
  recipeCount: 2,
  tags: ["baking"],
  ...changes,
});

const GRAMS_PER_CUP: Record<string, number> = { flour: 120, sugar: 198 };

export function recipe(changes: Partial<AppRecipe> = {}, lines = ["2 cups flour", "1/2 cup sugar", "1 cup matcha"]): AppRecipe {
  return {
    id: "r1",
    title: "Bread",
    description: null,
    imageUrl: null,
    sourceUrl: "https://example.com/bread",
    modified: false,
    servings: 4,
    servingsText: "4",
    prepTime: "10 min",
    cookTime: null,
    totalTime: null,
    instructions: ["Mix the flour and sugar.", "Bake at 350°F."],
    notes: "Cool first",
    tags: [],
    book: { id: "b1", name: "Family" },
    role: "owner",
    ingredients: lines.map((line, i) => {
      const parsed = parseIngredient(line);
      const gramsPerCup = GRAMS_PER_CUP[parsed.name ?? ""] ?? null;
      return {
        ...parsed,
        id: `i${i}`,
        substitute: null,
        conversion: { gramsPerCup, matchedName: null, matchSource: null, matchScore: null },
      };
    }),
    ...changes,
  };
}
