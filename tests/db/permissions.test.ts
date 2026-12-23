import { beforeAll, describe, expect, it } from "vitest";
import * as actions from "@/lib/actions";
import * as data from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { makeBook, makeRecipe, signInAs } from "./helpers";

/** Who may do what in a shared book. Each action runs once for every role. */

const ROLES = ["owner", "member", "viewer", "outsider"] as const;
type Who = (typeof ROLES)[number];
type Setup = Awaited<ReturnType<typeof makeBook>> & { recipeId: string; linkId: string; ownBook: string };

async function setup(who: Who): Promise<Setup> {
  const shared = await makeBook();
  const recipe = await makeRecipe(shared.book);
  const link = await prisma.shareLink.create({
    data: { bookId: shared.book.id, token: `token-${shared.book.id}` },
  });
  const own = await prisma.book.create({
    data: { name: "Own", memberships: { create: { userId: shared[who].id, role: "owner" } } },
  });
  signInAs(shared[who]);
  return { ...shared, recipeId: recipe.id, linkId: link.id, ownBook: own.id };
}

const form = { title: "New", ingredients: "1 egg", instructions: "Fry." };
const everyone: Who[] = ["owner", "member", "viewer"];
const editors: Who[] = ["owner", "member"];
const owners: Who[] = ["owner"];

const changes: [string, Who[], (s: Setup) => Promise<{ ok: boolean }>][] = [
  ["renameBook", owners, (s) => actions.renameBook(s.book.id, "Renamed")],
  ["setBookCover", owners, (s) => actions.setBookCover(s.book.id, "https://example.com/a.jpg")],
  ["deleteBook", owners, (s) => actions.deleteBook(s.book.id)],
  ["createShareLink", owners, (s) => actions.createShareLink(s.book.id, "member")],
  ["revokeShareLink", owners, (s) => actions.revokeShareLink(s.linkId)],
  ["makeOwner", owners, (s) => actions.makeOwner(s.book.id, s.member.id)],
  ["remove a member", owners, (s) =>
    // Not themselves, which is leaving.
    actions.leaveOrRemoveMember(s.book.id, s.viewer.id)],
  ["addManualRecipe", editors, (s) => actions.addManualRecipe(s.book.id, form)],
  ["updateRecipe", editors, (s) => actions.updateRecipe(s.recipeId, form)],
  ["deleteRecipe", editors, (s) => actions.deleteRecipe(s.recipeId)],
  ["deleteRecipes", editors, (s) => actions.deleteRecipes([s.recipeId])],
  ["tagRecipes", editors, (s) => actions.tagRecipes([s.recipeId], "quick")],
  ["move a recipe out", editors, (s) => actions.moveRecipes([s.recipeId], s.ownBook)],
];

/** Everything about the book that an action could have changed. */
const snapshot = (s: Setup) =>
  prisma.book.findUnique({
    where: { id: s.book.id },
    include: {
      memberships: { orderBy: { id: "asc" } },
      shareLinks: true,
      recipes: { include: { ingredients: true } },
    },
  });

describe.each(changes)("%s", (name, allowed, run) => {
  const cases = ROLES.filter((who) => !(name === "remove a member" && who === "viewer"));
  it.each(cases)("as %s", async (who) => {
    const s = await setup(who);
    const before = await snapshot(s);
    const res = await run(s);
    expect(res.ok).toBe(allowed.includes(who));
    if (allowed.includes(who)) expect(await snapshot(s)).not.toEqual(before);
    else expect(await snapshot(s)).toEqual(before);
  });

  it("signed out", async () => {
    const s = await setup("owner");
    const before = await snapshot(s);
    signInAs(null);
    await expect(run(s)).rejects.toThrow("redirected to /login");
    expect(await snapshot(s)).toEqual(before);
  });
});

describe("reading", () => {
  let s: Setup;
  beforeAll(async () => {
    s = await setup("owner");
  });

  it.each(ROLES)("as %s", async (who) => {
    signInAs(s[who]);
    const allowed = everyone.includes(who);
    expect((await data.getBookWithRecipes(s.book.id)) != null).toBe(allowed);
    expect((await data.getRecipeForUser(s.recipeId)) != null).toBe(allowed);
    expect((await data.getBookMembers(s.book.id)) != null).toBe(allowed);
    expect((await data.searchAllBooks("bread")).some((r) => r.id === s.recipeId)).toBe(allowed);
    expect((await data.getUserBooks()).some((b) => b.id === s.book.id)).toBe(allowed);
  });

  it("shows invite links to owners only", async () => {
    for (const who of everyone) {
      signInAs(s[who]);
      expect((await data.getBookMembers(s.book.id))!.shareLinks).toHaveLength(who === "owner" ? 1 : 0);
    }
  });
});

describe("bulk changes that include someone else's recipe", () => {
  it.each([
    ["deleteRecipes", (ids: string[]) => actions.deleteRecipes(ids)],
    ["tagRecipes", (ids: string[]) => actions.tagRecipes(ids, "mine")],
    ["moveRecipes", (ids: string[], own: string) => actions.moveRecipes(ids, own)],
  ] as const)("%s changes nothing", async (_name, run) => {
    const mine = await setup("owner");
    const theirs = await setup("owner");
    signInAs(mine.owner);
    const before = [await snapshot(mine), await snapshot(theirs)];
    expect((await run([mine.recipeId, theirs.recipeId], mine.ownBook)).ok).toBe(false);
    expect([await snapshot(mine), await snapshot(theirs)]).toEqual(before);
  });

  it("can't move a recipe into a book they can only view", async () => {
    const mine = await setup("viewer");
    const recipe = await makeRecipe({ id: mine.ownBook });
    expect((await actions.moveRecipes([recipe.id], mine.book.id)).ok).toBe(false);
  });
});

it("keeps custom weights private to their owner", async () => {
  const { owner, member } = await makeBook();
  signInAs(owner);
  await actions.addCustomWeight("matcha", 90);
  const [weight] = await data.getCustomWeights();
  signInAs(member);
  expect(await data.getCustomWeights()).toEqual([]);
  expect((await actions.deleteCustomWeight(weight.id)).ok).toBe(false);
  signInAs(owner);
  expect(await data.getCustomWeights()).toHaveLength(1);
});
