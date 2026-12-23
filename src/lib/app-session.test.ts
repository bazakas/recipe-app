import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const users = new Map<string, { id: string; name: string; email: string; image: string | null; sessionVersion: number }>();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null },
  },
}));

import {
  bearerToken,
  createSignInCode,
  isChallenge,
  justSignedIn,
  startAppSession,
  userIdFromAppToken,
  userIdFromSignInCode,
} from "@/lib/app-session";

const verifier = "a-secret-only-the-app-knows";
const challenge = createHash("sha256").update(verifier).digest("base64url");

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.useRealTimers();
  users.clear();
  users.set("u1", { id: "u1", name: "Sam", email: "sam@example.com", image: null, sessionVersion: 0 });
});

describe("app sessions", () => {
  it("round-trips and doesn't reveal the session version", async () => {
    const session = await startAppSession("u1");
    expect(session?.user).toEqual({ id: "u1", name: "Sam", email: "sam@example.com", image: null });
    expect(await userIdFromAppToken(session!.token)).toBe("u1");
  });

  it("ends when the user signs out everywhere or is deleted", async () => {
    const { token } = (await startAppSession("u1"))!;
    users.get("u1")!.sessionVersion = 1;
    expect(await userIdFromAppToken(token)).toBeNull();
    users.clear();
    expect(await userIdFromAppToken(token)).toBeNull();
    expect(await startAppSession("u1")).toBeNull();
  });

  it("rejects tokens that aren't sessions", async () => {
    expect(await userIdFromAppToken("nonsense")).toBeNull();
    expect(await userIdFromAppToken(await createSignInCode("u1", challenge))).toBeNull();
  });
});

describe("sign-in codes", () => {
  it("need the secret behind the challenge", async () => {
    const code = await createSignInCode("u1", challenge);
    expect(await userIdFromSignInCode(code, verifier)).toBe("u1");
    expect(await userIdFromSignInCode(code, "a guess")).toBeNull();
  });

  it("stop working after a few minutes", async () => {
    const code = await createSignInCode("u1", challenge);
    vi.useFakeTimers({ now: Date.now() + 5 * 60 * 1000 });
    expect(await userIdFromSignInCode(code, verifier)).toBeNull();
  });

  it("can't be a session token", async () => {
    const { token } = (await startAppSession("u1"))!;
    expect(await userIdFromSignInCode(token, verifier)).toBeNull();
  });
});

it("recognizes challenges and bearer headers", () => {
  expect(isChallenge(challenge)).toBe(true);
  expect(isChallenge("short")).toBe(false);
  expect(isChallenge(undefined)).toBe(false);
  expect(bearerToken(new Headers({ authorization: "Bearer abc" }))).toBe("abc");
  expect(bearerToken(new Headers({ authorization: "Basic abc" }))).toBeNull();
  expect(bearerToken(new Headers())).toBeNull();
});

describe("justSignedIn", () => {
  it("is true only for a minute after signing in", () => {
    expect(justSignedIn(Date.now() - 5_000)).toBe(true);
    expect(justSignedIn(Date.now() - 61_000)).toBe(false);
    expect(justSignedIn(undefined)).toBe(false); // signed in before this was recorded
  });
});
