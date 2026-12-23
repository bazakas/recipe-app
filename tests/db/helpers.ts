import type { Role } from "@/lib/authz";

/** Who the code under test thinks is asking. */
export const signedIn = { userId: null as string | null, headers: new Headers() };

export function signInAs(user: { id: string } | null) {
  signedIn.userId = user?.id ?? null;
}

const db = async () => (await import("@/lib/prisma")).prisma;

let count = 0;
export const unique = (name: string) => `${name}-${process.pid}-${++count}`;

export async function makeUser(data: Record<string, unknown> = {}) {
  return (await db()).user.create({
    data: { email: `${unique("user")}@example.com`, passwordHash: "", ...data },
  });
}

/** A book with one person in each role, plus someone who isn't in it. */
export async function makeBook(name = "Shared") {
  const [owner, member, viewer, outsider] = await Promise.all([
    makeUser(),
    makeUser(),
    makeUser(),
    makeUser(),
  ]);
  const book = await (await db()).book.create({
    data: {
      name,
      memberships: {
        create: [
          { userId: owner.id, role: "owner" },
          { userId: member.id, role: "member" },
          { userId: viewer.id, role: "viewer" },
        ],
      },
    },
  });
  return { book, owner, member, viewer, outsider };
}

export async function join(user: { id: string }, book: { id: string }, role: Role) {
  await (await db()).membership.create({ data: { userId: user.id, bookId: book.id, role } });
}

export async function makeRecipe(
  book: { id: string },
  { ingredients = ["1 cup flour"], ...data }: Record<string, unknown> & { ingredients?: string[] } = {},
) {
  return (await db()).recipe.create({
    data: {
      title: "Bread",
      instructions: ["Mix.", "Bake."],
      bookId: book.id,
      ingredients: { create: ingredients.map((raw, order) => ({ raw, order })) },
      ...data,
    },
  });
}

/** Call an /api/mobile route the way the phone app does. */
export async function callApp<P extends Record<string, string>>(
  route: (req: Request, ctx: { params: Promise<P> }) => Promise<Response>,
  {
    user,
    token,
    params,
    query = "",
    body,
    method = body === undefined ? "GET" : "POST",
  }: {
    user?: { id: string };
    token?: string;
    params?: P;
    query?: string;
    body?: unknown;
    method?: string;
  } = {},
) {
  if (user) {
    const { startAppSession } = await import("@/lib/app-session");
    token = (await startAppSession(user.id))!.token;
  }
  const req = new Request(`http://localhost/api/mobile${query}`, {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  signedIn.headers = req.headers;
  const res = await route(req, { params: Promise.resolve(params ?? ({} as P)) });
  return { status: res.status, body: await res.json() };
}
