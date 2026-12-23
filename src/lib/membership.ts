import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Who belongs to a book, and who owns it. */

type Result = { ok: true } | { ok: false; error: string };

const fail = (error: string): Result => ({ ok: false, error });

type MemberRow = { userId: string; role: string };

/**
 * Runs a change to a book's members on its own, so that two people acting at
 * the same moment (say, both owners leaving) can't leave it without an owner.
 */
function withMembers(
  bookId: string,
  change: (tx: Prisma.TransactionClient, members: MemberRow[]) => Promise<Result>,
): Promise<Result> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
    const members = await tx.membership.findMany({
      where: { bookId },
      select: { userId: true, role: true },
    });
    return change(tx, members);
  });
}

const roleOf = (members: MemberRow[], userId: string) =>
  members.find((m) => m.userId === userId)?.role ?? null;

/** Make a member a co-owner. Owners all have the same powers. */
export function promoteToOwner(
  actorId: string,
  bookId: string,
  targetId: string,
): Promise<Result> {
  return withMembers(bookId, async (tx, members) => {
    if (roleOf(members, actorId) !== "owner")
      return fail("Only an owner can make someone else an owner.");
    if (!roleOf(members, targetId)) return fail("That person isn't a member.");

    await tx.membership.update({
      where: { userId_bookId: { userId: targetId, bookId } },
      data: { role: "owner" },
    });
    return { ok: true };
  });
}

/** Take someone out of a book: yourself, or a non-owner if you're an owner. */
export function removeFromBook(
  actorId: string,
  bookId: string,
  targetId: string,
): Promise<Result> {
  return withMembers(bookId, async (tx, members) => {
    const actorRole = roleOf(members, actorId);
    if (!actorRole) return fail("You're not a member of this book.");
    const targetRole = roleOf(members, targetId);
    if (!targetRole) return fail("That person isn't a member.");

    if (targetId !== actorId) {
      if (actorRole !== "owner") return fail("Only an owner can remove members.");
      if (targetRole === "owner") return fail("Owners can't remove each other.");
    } else if (targetRole === "owner") {
      if (members.length === 1)
        return fail("You're the only person in this book. Delete it instead.");
      if (members.filter((m) => m.role === "owner").length === 1)
        return fail("Make someone else an owner in the sharing panel before you leave.");
    }

    await tx.membership.delete({
      where: { userId_bookId: { userId: targetId, bookId } },
    });
    return { ok: true };
  });
}
