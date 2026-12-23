import type { AppError } from "@/lib/app-api-types";

export const SITE_URL =
  process.env.EXPO_PUBLIC_SITE_URL ?? "https://recipe-app-iota-one.vercel.app";

const TIMEOUT_MS = 20_000;
// Adding a recipe waits for the server to read another website.
const SLOW_TIMEOUT_MS = 60_000;

/** The server answered with an error. `status` 0 means it couldn't be reached. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Call the website's /api/mobile routes. */
export async function request<T>(
  path: string,
  {
    token,
    body,
    method = body ? "POST" : "GET",
  }: {
    token?: string | null;
    /** Sent as JSON, or as a photo if it's a JPEG's bytes. */
    body?: object | Uint8Array<ArrayBuffer>;
    method?: "GET" | "POST" | "DELETE";
  } = {},
): Promise<T> {
  const isPhoto = body instanceof Uint8Array;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), body ? SLOW_TIMEOUT_MS : TIMEOUT_MS);
  try {
    const res = await fetch(`${SITE_URL}/api/mobile/${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": isPhoto ? "image/jpeg" : "application/json" } : {}),
      },
      body: isPhoto ? body : body && JSON.stringify(body),
      signal: controller.signal,
    });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const message = (data as AppError | null)?.error;
      throw new ApiError(message ?? "Something went wrong. Please try again.", res.status);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("Can't reach Recipe Box. Check your connection.", 0);
  } finally {
    clearTimeout(timer);
  }
}

export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
}
