import { createHash } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";

/**
 * Sign-in for the phone app, which sends a token instead of a cookie.
 *
 * Signing in with Google happens on the website, in a browser sheet the app
 * opens. The site hands back a short-lived code that only works together with a
 * secret the app kept to itself (PKCE), so a leaked code is useless.
 */

// Each kind of token is encrypted with its own salt, so one can't be used as
// another, or as a website cookie.
const SESSION = { salt: "recipe-box-app-session", maxAge: 180 * 24 * 60 * 60 };
const CODE = { salt: "recipe-box-app-code", maxAge: 2 * 60 };

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

async function read<T>(token: string, salt: string): Promise<T | null> {
  try {
    return await decode<T>({ token, secret: secret(), salt });
  } catch {
    return null; // expired, tampered with, or a different kind of token
  }
}

/** The token in an "Authorization: Bearer …" header, or null. */
export function bearerToken(headers: Pick<Headers, "get">): string | null {
  return headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1] ?? null;
}

const profile = {
  id: true,
  name: true,
  email: true,
  image: true,
  sessionVersion: true,
} as const;

/** A new app session for a user, or null if the account is gone. */
export async function startAppSession(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: profile });
  if (!user) return null;
  const { sessionVersion, ...rest } = user;
  const token = await encode({
    token: { id: user.id, sessionVersion },
    secret: secret(),
    ...SESSION,
  });
  return { token, user: rest };
}

/** Whose session this is, or null if it ended or was signed out everywhere. */
export async function userIdFromAppToken(token: string): Promise<string | null> {
  const session = await read<{ id?: string; sessionVersion?: number }>(token, SESSION.salt);
  if (!session?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { sessionVersion: true },
  });
  return user && user.sessionVersion === session.sessionVersion ? session.id : null;
}

/** Whether this looks like a challenge: a base64url SHA-256 hash. */
export function isChallenge(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{43}$/.test(value);
}

/** A code the app can trade for a session, if it knows the challenge's secret. */
export function createSignInCode(userId: string, challenge: string): Promise<string> {
  return encode({ token: { id: userId, challenge }, secret: secret(), ...CODE });
}

/** The link that opens the phone app and signs it in as this user. */
export async function appSignInUrl(userId: string, challenge: string): Promise<string> {
  const code = await createSignInCode(userId, challenge);
  return `recipebox://signed-in?code=${encodeURIComponent(code)}`;
}

/**
 * Whether someone signed in to the website moments ago. If so, choosing the
 * account was their go-ahead for the app too. Otherwise the app sign-in page
 * has to ask, or any link to it could sign an app in without them knowing.
 */
export function justSignedIn(signedInAt: number | undefined): boolean {
  return signedInAt != null && Date.now() - signedInAt < 60_000;
}

/** The user a code was made for, or null if the code or its secret is wrong. */
export async function userIdFromSignInCode(
  code: string,
  verifier: string,
): Promise<string | null> {
  const claims = await read<{ id?: string; challenge?: string }>(code, CODE.salt);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return claims?.id && claims.challenge === challenge ? claims.id : null;
}
