import { prisma } from "@/lib/prisma";

/**
 * The app user for someone Google says owns `email`, created on first sign-in.
 *
 * Signing up with a password doesn't prove you own the address, so an existing
 * account may have been made by someone else. The first Google sign-in proves
 * ownership: it removes any earlier password and signs out every session.
 */
export async function claimAccountForGoogle(email: string, name?: string | null) {
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, emailVerified: true },
  });

  if (!existing) {
    await prisma.user.create({
      data: {
        email,
        name: name ?? null,
        passwordHash: "", // OAuth-only account; can't sign in with a password
        emailVerified: new Date(),
        memberships: { create: { role: "owner", book: { create: { name: "My Recipes" } } } },
      },
    });
    return;
  }
  if (existing.emailVerified) return;

  await prisma.user.updateMany({
    where: { id: existing.id, emailVerified: null },
    data: {
      emailVerified: new Date(),
      ...(existing.passwordHash
        ? { passwordHash: "", sessionVersion: { increment: 1 } }
        : {}),
    },
  });
}
