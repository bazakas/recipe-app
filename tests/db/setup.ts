import { afterEach, beforeEach, inject, vi } from "vitest";
import { signedIn } from "./helpers";

// Set before anything imports Prisma, so .env can't point the tests elsewhere.
process.env.DATABASE_URL = inject("databaseUrl");
process.env.AUTH_SECRET = "test-secret";
// Nothing here may reach a paid or live service.
for (const key of [
  "ANTHROPIC_API_KEY",
  "TAVILY_API_KEY",
  "JINA_API_KEY",
  "BLOB_STORE_ID",
  "BLOB_READ_WRITE_TOKEN",
]) {
  delete process.env[key];
}
beforeEach(() => {
  vi.stubGlobal("fetch", () => Promise.reject(new Error("tests can't use the network")));
});

vi.mock("next/headers", () => ({ headers: async () => signedIn.headers }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
// The website's cookie session. App tokens go through the real code instead.
vi.mock("@/auth", () => ({
  auth: async () => (signedIn.userId ? { user: { id: signedIn.userId } } : null),
}));

afterEach(() => {
  signedIn.userId = null;
  signedIn.headers = new Headers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
