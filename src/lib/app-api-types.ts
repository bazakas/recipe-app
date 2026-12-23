import type { DisplayIngredient } from "@/lib/ingredient-display";

/**
 * What /api/mobile returns, shared with the phone app in mobile/.
 *
 * Installed copies of the app keep running after the site changes, so only add
 * to these: don't rename or remove anything an older app reads.
 */

export type AppRole = "owner" | "member" | "viewer";

export type AppUser = {
  id: string;
  name: string | null;
  email: string;
  /** Missing from sessions saved by the first version of the app. */
  image?: string | null;
};
export type AppSession = { token: string; user: AppUser };

export type AppBook = {
  id: string;
  name: string;
  role: AppRole;
  recipeCount: number;
  memberCount: number;
  coverImage: string | null;
  fallbackImage: string | null;
};
export type AppBooks = { books: AppBook[] };

export type AppRecipeCard = {
  id: string;
  title: string;
  imageUrl: string | null;
  totalTime: string | null;
  servingsText: string | null;
  ingredientCount: number;
};
export type AppBookRecipes = {
  id: string;
  name: string;
  role: AppRole;
  /** Recipes matching the search and tag; `recipeCount` is the whole book. */
  recipes: AppRecipeCard[];
  recipeCount: number;
  /** Every tag in the book, most used first. */
  tags: string[];
};

export type AppSearchResults = {
  recipes: { id: string; title: string; imageUrl: string | null; book: { name: string } }[];
};

export type AppRecipe = {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  modified: boolean;
  servings: number | null;
  servingsText: string | null;
  prepTime: string | null;
  cookTime: string | null;
  totalTime: string | null;
  instructions: string[];
  notes: string | null;
  tags: string[];
  book: { id: string; name: string };
  role: AppRole;
  ingredients: (DisplayIngredient & { id: string })[];
};

export type AppAccount = {
  name: string;
  email: string;
  /** "" when they have no picture. */
  image: string;
  /** False for people who have only signed in with Google. */
  hasPassword: boolean;
  /** Whether photos can be uploaded, or only linked to. */
  canUpload: boolean;
};

export type AppWeight = { id: string; name: string; gramsPerCup: number };
export type AppWeights = { weights: AppWeight[] };

export type AppAddedRecipe = { recipeId: string };
export type AppError = { error: string };
