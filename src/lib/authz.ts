import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { bearerToken, userIdFromAppToken } from "@/lib/app-session";
import { prisma } from "@/lib/prisma";

export type Role = "owner" | "member" | "viewer";

// Role hierarchy for permission checks. Higher number = more privileges.
// "viewer" isn't granted anywhere yet, but is defined so it drops in later
// with no schema change (see the Membership model comment).
const RANK: Record<Role, number> = { viewer: 0, member: 1, owner: 2 };

export function canView(role: Role | null): boolean {
  return role != null;
}
/** Can add/delete recipes in the book. */
export function canEdit(role: Role | null): boolean {
  return role != null && RANK[role] >= RANK.member;
}
/** Can rename/delete the book and manage members/share links. */
export function canManage(role: Role | null): boolean {
  return role === "owner";
}

/**
 * The signed-in session, or null. Checking it reads the database, so a page and
 * its data loaders share one check per request.
 */
export const getSession = cache(() => auth());

/** The signed-in user's id, or null. The phone app sends a token, not a cookie. */
export async function currentUserId(): Promise<string | null> {
  const token = bearerToken(await headers());
  if (token) return (await userIdFromAppToken(token)) ?? null;
  const session = await getSession();
  return session?.user?.id ?? null;
}

/**
 * Redirects to /login if not signed in; returns the user id otherwise.
 * Used by page data loaders and server actions (both valid redirect contexts),
 * as a reliable guard independent of middleware.
 */
export async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) redirect("/login");
  return id;
}

/** The user's role in a book, or null if they're not a member. */
export async function getBookRole(
  userId: string,
  bookId: string,
): Promise<Role | null> {
  const membership = await prisma.membership.findUnique({
    where: { userId_bookId: { userId, bookId } },
    select: { role: true },
  });
  return (membership?.role as Role | undefined) ?? null;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}
export class ForbiddenError extends Error {
  constructor() {
    super("Forbidden");
    this.name = "ForbiddenError";
  }
}
