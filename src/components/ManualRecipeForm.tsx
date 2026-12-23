"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addManualRecipe, updateRecipe } from "@/lib/actions";
import { TagField } from "@/components/TagField";
import { PhotoField, photoPreview } from "@/components/PhotoField";
import { uploadPhoto, type PhotoValue } from "@/lib/photo-upload";

export type RecipeFormValues = {
  title: string;
  servings: string;
  prepTime: string;
  cookTime: string;
  totalTime: string;
  imageUrl: string;
  ingredients: string;
  instructions: string;
  notes: string;
  tags: string;
};

const EMPTY: RecipeFormValues = {
  title: "",
  servings: "",
  prepTime: "",
  cookTime: "",
  totalTime: "",
  imageUrl: "",
  ingredients: "",
  instructions: "",
  notes: "",
  tags: "",
};

export function ManualRecipeForm({
  bookId,
  recipeId,
  initial,
  tagSuggestions,
  canUpload,
}: {
  bookId: string;
  recipeId?: string; // present → edit mode
  initial?: RecipeFormValues;
  tagSuggestions: string[];
  canUpload: boolean;
}) {
  const router = useRouter();
  const isEdit = Boolean(recipeId);
  const [form, setForm] = useState<RecipeFormValues>(initial ?? EMPTY);
  const [photo, setPhoto] = useState<PhotoValue>(form.imageUrl);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof RecipeFormValues>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const preview = photoPreview(photo);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    let imageUrl: string;
    try {
      imageUrl = await uploadPhoto(photo);
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
      return;
    }
    setPhoto(imageUrl); // so saving again after an error doesn't upload twice
    const values = { ...form, imageUrl };
    const res = isEdit
      ? await updateRecipe(recipeId!, values)
      : await addManualRecipe(bookId, values);
    setPending(false);
    if (res.ok) {
      router.push(`/recipes/${res.recipeId}`);
      router.refresh();
    } else {
      setError(res.error);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-5">
      <Field label="Title">
        <input
          required
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="Grandma's apple pie"
          className="field-input"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Servings">
          <input
            value={form.servings}
            onChange={(e) => set("servings", e.target.value)}
            placeholder="8"
            className="field-input"
          />
        </Field>
        <Field label="Prep time">
          <input
            value={form.prepTime}
            onChange={(e) => set("prepTime", e.target.value)}
            placeholder="15 min"
            className="field-input"
          />
        </Field>
        <Field label="Cook time">
          <input
            value={form.cookTime}
            onChange={(e) => set("cookTime", e.target.value)}
            placeholder="45 min"
            className="field-input"
          />
        </Field>
        <Field label="Total time">
          <input
            value={form.totalTime}
            onChange={(e) => set("totalTime", e.target.value)}
            placeholder="1 hr"
            className="field-input"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Photo preview"
            className="aspect-[16/9] w-full rounded-xl border border-line object-cover sm:w-56"
          />
        )}
        <div className="min-w-0 flex-1">
          <PhotoField
            label="Photo (optional)"
            value={photo}
            onChange={setPhoto}
            canUpload={canUpload}
            disabled={pending}
          />
        </div>
      </div>

      <Field
        label="Ingredients"
        hint="One per line. Shorthand works: t = teaspoon, T = tablespoon."
      >
        <textarea
          required
          value={form.ingredients}
          onChange={(e) => set("ingredients", e.target.value)}
          rows={8}
          placeholder={"1 1/2 cups all-purpose flour\n1 t vanilla\n2 T butter, melted\n3 large eggs"}
          className="field-input font-mono text-sm leading-relaxed"
        />
      </Field>

      <Field label="Instructions" hint="One step per line">
        <textarea
          value={form.instructions}
          onChange={(e) => set("instructions", e.target.value)}
          rows={8}
          placeholder={"Preheat oven to 350°F.\nWhisk the dry ingredients.\nFold in the wet ingredients and bake 45 minutes."}
          className="field-input text-sm leading-relaxed"
        />
      </Field>

      <Field label="Notes (optional)" hint="Shown at the bottom of the recipe">
        <textarea
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          rows={4}
          placeholder={"Tips, substitutions, or reminders — e.g. “Use very ripe bananas” or “Freezes well.”"}
          className="field-input text-sm leading-relaxed"
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="label-caps">Tags (optional)</span>
        <TagField
          value={form.tags}
          onChange={(v) => set("tags", v)}
          suggestions={tagSuggestions}
        />
        <span className="text-xs text-muted">
          Separate with commas. Everyone in the book sees the same tags.
        </span>
      </div>

      {error && <p className="text-sm text-hot">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg disabled:opacity-60"
        >
          {pending ? "Saving…" : isEdit ? "Save changes" : "Save recipe"}
        </button>
        <button
          type="button"
          onClick={() => router.push(isEdit ? `/recipes/${recipeId}` : `/books/${bookId}`)}
          className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium text-muted hover:text-ink"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label-caps">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}
