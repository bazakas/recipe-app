"use client";

import { useState } from "react";
import { shrinkPhoto, type PhotoValue } from "@/lib/photo-upload";
import { isStoredPhoto } from "@/lib/photo-url";

/** The image a photo field would show, or null while there isn't one. */
export function photoPreview(value: PhotoValue): string | null {
  if (typeof value !== "string") return value.previewUrl;
  return /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}

/**
 * Choose a photo from this device or paste an image link. A chosen photo stays
 * on the device until the form is saved. When uploads are off, only the link
 * box shows.
 */
export function PhotoField({
  label,
  value,
  onChange,
  canUpload,
  hint,
  disabled = false,
}: {
  label: string;
  value: PhotoValue;
  onChange: (value: PhotoValue) => void;
  canUpload: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // An uploaded photo's own address means nothing to people, so it isn't shown.
  const link = typeof value === "string" && !isStoredPhoto(value) ? value : "";

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still counts
    if (!file) return;
    setReading(true);
    setError(null);
    try {
      onChange(await shrinkPhoto(file));
    } catch (err) {
      setError((err as Error).message);
    }
    setReading(false);
  }

  function change(next: string) {
    setError(null);
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="label-caps">{label}</span>
      {(canUpload || value) && (
        <div className="flex flex-wrap items-center gap-2">
          {canUpload && (
            <label
              className={`rounded-lg border border-line px-4 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-accent ${
                disabled || reading ? "opacity-60" : "cursor-pointer hover:bg-surface-2"
              }`}
            >
              {reading ? "Opening…" : value ? "Change photo" : "Choose photo"}
              <input
                type="file"
                accept="image/*"
                onChange={onPick}
                disabled={disabled || reading}
                className="sr-only"
              />
            </label>
          )}
          {value && (
            <button
              type="button"
              onClick={() => change("")}
              disabled={disabled || reading}
              className="rounded-lg px-3 py-2 text-sm font-medium text-hot hover:underline disabled:opacity-60"
            >
              Remove photo
            </button>
          )}
        </div>
      )}
      <input
        value={link}
        onChange={(e) => change(e.target.value)}
        disabled={disabled || reading}
        aria-label={`${label} link`}
        placeholder={canUpload ? "Or paste an image link" : "Paste an image link"}
        className="field-input"
      />
      {hint && <span className="text-xs text-muted">{hint}</span>}
      {error && (
        <p role="alert" className="text-sm text-hot">
          {error}
        </p>
      )}
    </div>
  );
}
