"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PhotoField, photoPreview } from "@/components/PhotoField";
import type { PhotoValue } from "@/lib/photo-upload";

/**
 * Modal for setting a book's cover photo, with a live preview.
 * Saving with no photo clears the custom cover (the card then falls back
 * to a recipe photo, or the book's initial).
 */
export function BookCoverDialog({
  open,
  initialValue,
  canUpload,
  pending = false,
  error = null,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  initialValue: string;
  canUpload: boolean;
  pending?: boolean;
  error?: string | null;
  onConfirm: (value: PhotoValue) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState<PhotoValue>(initialValue);

  useEffect(() => {
    if (open) setValue(initialValue);
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending, onCancel]);

  if (!open || typeof document === "undefined") return null;

  const preview = photoPreview(value);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
      onClick={() => !pending && onCancel()}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(value);
        }}
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow)]"
      >
        <h2 className="font-title text-2xl">Book photo</h2>
        <div className="mt-4 aspect-[3/2] w-full overflow-hidden rounded-xl border border-line bg-accent-soft">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Cover preview" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted">
              No photo chosen
            </div>
          )}
        </div>
        <div className="mt-4">
          <PhotoField
            label="Photo"
            value={value}
            onChange={setValue}
            canUpload={canUpload}
            disabled={pending}
            hint="With none, the book shows a photo from one of its recipes, or its initial."
          />
        </div>
        {error && <p className="mt-3 text-sm text-hot">{error}</p>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-muted hover:text-ink disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-fg disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
