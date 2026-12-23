import { notFound } from "next/navigation";
import { getSession } from "@/lib/authz";
import { getUserBooks, getRecipeForUser } from "@/lib/data";
import { AppHeader } from "@/components/AppHeader";
import { RecipeView } from "@/components/RecipeView";

export default async function RecipePage({
  params,
}: {
  params: Promise<{ recipeId: string }>;
}) {
  const { recipeId } = await params;
  const [session, recipe, books] = await Promise.all([
    getSession(),
    getRecipeForUser(recipeId),
    getUserBooks(),
  ]);
  if (!recipe) notFound();

  const userLabel = session?.user?.name || session?.user?.email || "You";

  return (
    <>
      <AppHeader books={books} activeBookId={recipe.book.id} userLabel={userLabel} />
      <RecipeView recipe={recipe} />
    </>
  );
}
