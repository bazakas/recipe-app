/**
 * Where to go after signing in. Keeps only the path, so a crafted
 * ?callbackUrl= can't send someone to another site.
 */
export function returnPath(callbackUrl: string | null | undefined): string {
  if (!callbackUrl) return "/";
  try {
    const { pathname, search, hash } = new URL(callbackUrl, "http://localhost");
    if (!pathname.startsWith("/")) return "/"; // e.g. "javascript:…"
    // "//evil.com" would be read as another site.
    return pathname.replace(/^\/+/, "/") + search + hash;
  } catch {
    return "/";
  }
}

/** Link to /login or /signup that comes back to `path` afterwards. */
export function authHref(page: "/login" | "/signup", path: string): string {
  return path === "/" ? page : `${page}?callbackUrl=${encodeURIComponent(path)}`;
}
