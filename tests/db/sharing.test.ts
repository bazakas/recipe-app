import { describe, expect, it } from "vitest";
import { createShareLink, joinByToken, leaveBook, leaveOrRemoveMember, makeOwner, revokeShareLink } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { join, makeBook, makeUser, signInAs } from "./helpers";

const roles = async (bookId: string) =>
  Object.fromEntries(
    (await prisma.membership.findMany({ where: { bookId } })).map((m) => [m.userId, m.role]),
  );

async function invite(role = "member") {
  const shared = await makeBook();
  signInAs(shared.owner);
  const res = await createShareLink(shared.book.id, role);
  if (!res.ok) throw new Error(res.error);
  const link = await prisma.shareLink.findUniqueOrThrow({ where: { token: res.token } });
  return { ...shared, token: res.token, link };
}

describe("invite links", () => {
  it.each(["member", "viewer"])("let someone in as a %s", async (role) => {
    const { book, outsider, token } = await invite(role);
    signInAs(outsider);
    expect(await joinByToken(token)).toEqual({ ok: true, bookId: book.id });
    expect((await roles(book.id))[outsider.id]).toBe(role);
  });

  it("can't hand out ownership", async () => {
    const { book } = await invite();
    expect((await createShareLink(book.id, "owner")).ok).toBe(false);
  });

  it("are long, random and different each time", async () => {
    const [a, b] = [await invite(), await invite()];
    expect(a.token).toMatch(/^[\w-]{24}$/);
    expect(a.token).not.toBe(b.token);
  });

  it("don't change the role of someone who's already in", async () => {
    const { book, owner, viewer, token } = await invite();
    for (const user of [owner, viewer]) {
      signInAs(user);
      expect((await joinByToken(token)).ok).toBe(true);
    }
    expect(await roles(book.id)).toMatchObject({ [owner.id]: "owner", [viewer.id]: "viewer" });
  });

  it("stop working when revoked, expired or made up", async () => {
    const { book, outsider, owner, token, link } = await invite();
    const expired = await prisma.shareLink.create({
      data: { bookId: book.id, token: `old-${book.id}`, expiresAt: new Date(Date.now() - 1000) },
    });
    signInAs(owner);
    await revokeShareLink(link.id);
    signInAs(outsider);
    for (const t of [token, expired.token, "nonsense"]) expect((await joinByToken(t)).ok).toBe(false);
    expect(await roles(book.id)).not.toHaveProperty(outsider.id);
  });

  it("tell signed-out people to sign in", async () => {
    const { token } = await invite();
    signInAs(null);
    expect(await joinByToken(token)).toEqual({ ok: false, signedOut: true });
  });

  it.fails("KNOWN BUG: joining twice at once works", async () => {
    const { outsider, token } = await invite();
    signInAs(outsider);
    const results = await Promise.all([joinByToken(token), joinByToken(token)]);
    expect(results.every((r) => r.ok)).toBe(true);
  });

  it.fails("KNOWN BUG: a removed member can't come back with the old link", async () => {
    const { book, owner, outsider, token } = await invite();
    signInAs(outsider);
    await joinByToken(token);
    signInAs(owner);
    await leaveOrRemoveMember(book.id, outsider.id);
    signInAs(outsider);
    await joinByToken(token);
    expect(await roles(book.id)).not.toHaveProperty(outsider.id);
  });
});

describe("owners", () => {
  it("can make a co-owner, but not of someone outside the book", async () => {
    const { book, owner, member, outsider } = await makeBook();
    signInAs(owner);
    expect((await makeOwner(book.id, member.id)).ok).toBe(true);
    expect((await makeOwner(book.id, outsider.id)).ok).toBe(false);
    expect(await roles(book.id)).toMatchObject({ [owner.id]: "owner", [member.id]: "owner" });
  });

  it("can't remove each other", async () => {
    const { book, owner, outsider } = await makeBook();
    await join(outsider, book, "owner");
    signInAs(owner);
    expect((await leaveOrRemoveMember(book.id, outsider.id)).ok).toBe(false);
  });

  it("can only leave once someone else owns the book", async () => {
    const { book, owner, member } = await makeBook();
    signInAs(owner);
    expect((await leaveBook(book.id)).ok).toBe(false);
    await makeOwner(book.id, member.id);
    expect((await leaveBook(book.id)).ok).toBe(true);
    expect(await roles(book.id)).not.toHaveProperty(owner.id);
  });

  it("can't leave a book they're alone in", async () => {
    const user = await makeUser();
    const book = await prisma.book.create({
      data: { name: "Mine", memberships: { create: { userId: user.id, role: "owner" } } },
    });
    signInAs(user);
    expect((await leaveBook(book.id)).ok).toBe(false);
  });
});

it("lets members leave by themselves", async () => {
  const { book, member } = await makeBook();
  signInAs(member);
  expect((await leaveBook(book.id)).ok).toBe(true);
  expect((await leaveBook(book.id)).ok).toBe(false);
});
