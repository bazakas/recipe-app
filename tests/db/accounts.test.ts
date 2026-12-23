import bcrypt from "bcryptjs";
import type { NextAuthConfig } from "next-auth";
import { describe, expect, it, vi } from "vitest";
import { POST as signup } from "@/app/api/signup/route";
import { claimAccountForGoogle } from "@/lib/account-linking";
import { approveAppSignIn, changePassword, updateProfile } from "@/lib/actions";
import { startAppSession, userIdFromAppToken } from "@/lib/app-session";
import { userFromPassword } from "@/lib/password-sign-in";
import { prisma } from "@/lib/prisma";
import { makeUser, signInAs, unique } from "./helpers";

const post = async (body: unknown) => {
  const res = await signup(
    new Request("http://localhost/api/signup", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
};
const newEmail = () => `${unique("New.Person")}@Example.com`;
const withPassword = async (password: string) =>
  makeUser({ passwordHash: await bcrypt.hash(password, 4) });

describe("signing up", () => {
  it("makes an account and a first book, and the password works", async () => {
    const email = newEmail();
    const { status, body } = await post({ email, password: "long enough", name: " Sam " });
    expect(status).toBe(201);
    expect(Object.keys(body)).toEqual(["id", "email"]);
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: body.id },
      include: { memberships: { include: { book: true } } },
    });
    expect(user).toMatchObject({ email: email.toLowerCase(), name: "Sam", emailVerified: null });
    expect(user.passwordHash).not.toContain("long enough");
    expect(user.memberships).toMatchObject([{ role: "owner", book: { name: "My Recipes" } }]);
    expect(await userFromPassword({ email: email.toUpperCase(), password: "long enough" })).toMatchObject({
      id: user.id,
    });
  });

  it("refuses a second account for the same address, however it's typed", async () => {
    const email = newEmail();
    await post({ email, password: "long enough" });
    expect((await post({ email: email.toUpperCase(), password: "another one" })).status).toBe(409);
  });

  it.each([
    ["a short password", { email: "a@example.com", password: "short" }],
    ["a bad address", { email: "nope", password: "long enough" }],
    ["nothing", {}],
    ["something that isn't JSON", "{"],
  ])("refuses %s", async (_, body) => expect((await post(body)).status).toBe(400));

  it.fails("KNOWN BUG: pressing the button twice gives a clear answer", async () => {
    const email = newEmail();
    const results = await Promise.all([
      post({ email, password: "long enough" }),
      post({ email, password: "long enough" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe("signing in with a password", () => {
  it("needs the right one", async () => {
    const user = await withPassword("correct horse");
    expect(await userFromPassword({ email: user.email, password: "wrong horse" })).toBeNull();
    expect(await userFromPassword({ email: "nobody@example.com", password: "x" })).toBeNull();
    expect(await userFromPassword({ email: user.email })).toBeNull();
    expect(await userFromPassword({ email: { contains: "@" }, password: "x" })).toBeNull();
  });

  it("isn't possible for Google-only accounts", async () => {
    const user = await makeUser();
    for (const password of ["", " "]) {
      expect(await userFromPassword({ email: user.email, password })).toBeNull();
    }
  });
});

describe("changing a password", () => {
  it("needs the current one", async () => {
    const user = await withPassword("old password");
    signInAs(user);
    expect((await changePassword("", "new password")).ok).toBe(false);
    expect((await changePassword("guess", "new password")).ok).toBe(false);
    expect((await changePassword("old password", "short")).ok).toBe(false);
    expect((await changePassword("old password", "new password")).ok).toBe(true);
    expect(await userFromPassword({ email: user.email, password: "old password" })).toBeNull();
    expect(await userFromPassword({ email: user.email, password: "new password" })).not.toBeNull();
  });

  it("lets a Google account set a first one", async () => {
    const user = await makeUser();
    signInAs(user);
    expect((await changePassword("", "new password")).ok).toBe(true);
    expect(await userFromPassword({ email: user.email, password: "new password" })).not.toBeNull();
  });

  it.fails("KNOWN BUG: signs out other devices", async () => {
    const user = await withPassword("old password");
    const stolen = (await startAppSession(user.id))!.token;
    signInAs(user);
    await changePassword("old password", "new password");
    expect(await userIdFromAppToken(stolen)).toBeNull();
  });
});

describe("the first Google sign-in", () => {
  it("creates an account with a book", async () => {
    const email = newEmail().toLowerCase();
    await claimAccountForGoogle(email, "Sam");
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: true } });
    expect(user).toMatchObject({ name: "Sam", passwordHash: "" });
    expect(user.emailVerified).not.toBeNull();
    expect(user.memberships).toHaveLength(1);
  });

  it("takes the account from whoever made it with a password, once", async () => {
    const user = await withPassword("someone else's");
    const theirs = (await startAppSession(user.id))!.token;
    await claimAccountForGoogle(user.email);
    expect(await userFromPassword({ email: user.email, password: "someone else's" })).toBeNull();
    expect(await userIdFromAppToken(theirs)).toBeNull();

    // A password set after that is really theirs, so it stays.
    signInAs(user);
    await changePassword("", "my own password");
    await claimAccountForGoogle(user.email);
    expect(await userFromPassword({ email: user.email, password: "my own password" })).not.toBeNull();
  });
});

describe("the profile", () => {
  it("trims the name and ignores image links that aren't web addresses", async () => {
    signInAs(await makeUser());
    expect(await updateProfile(`  ${"x".repeat(100)}`, "data:text/html,hi")).toEqual({
      ok: true,
      name: "x".repeat(80),
      image: null,
    });
    expect(await updateProfile(" ", " https://example.com/me.jpg ")).toEqual({
      ok: true,
      name: null,
      image: "https://example.com/me.jpg",
    });
  });

  // The picture's address goes in the sign-in cookie, and servers refuse
  // requests whose cookies are too big.
  it.fails("KNOWN BUG: refuses an image link too long for the sign-in cookie", async () => {
    signInAs(await makeUser());
    const res = await updateProfile("Sam", `https://example.com/${"x".repeat(20_000)}`);
    expect(res.ok && res.image).toBeFalsy();
  });
});

it("only gives the phone app a link for a real challenge", async () => {
  signInAs(await makeUser());
  expect((await approveAppSignIn("nope")).ok).toBe(false);
  const res = await approveAppSignIn("x".repeat(43));
  expect(res.ok && res.appUrl).toMatch(/^recipebox:\/\/signed-in\?code=/);
  signInAs(null);
  await expect(approveAppSignIn("x".repeat(43))).rejects.toThrow("redirected to /login");
});

describe("website sessions", () => {
  let config: NextAuthConfig | undefined;
  async function callbacks() {
    vi.doMock("next-auth", () => ({
      default: (c: NextAuthConfig) => {
        config = c;
        return {};
      },
    }));
    await vi.importActual("@/auth");
    return config!.callbacks as unknown as {
      jwt: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
      signIn: (args: Record<string, unknown>) => Promise<boolean>;
      authorized: (args: { auth: unknown; request: { nextUrl: URL } }) => boolean;
    };
  }

  it("end when signed out everywhere or the account is gone", async () => {
    const { jwt } = await callbacks();
    const user = await makeUser({ name: "Sam" });
    const token = (await jwt({ token: { email: user.email }, user: { email: user.email } }))!;
    expect(token).toMatchObject({ id: user.id, name: "Sam", sessionVersion: 0 });
    expect(await jwt({ token: { ...token } })).toMatchObject({ id: user.id });
    await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: 1 } });
    expect(await jwt({ token: { ...token } })).toBeNull();
    await prisma.user.delete({ where: { id: user.id } });
    expect(await jwt({ token: { ...token } })).toBeNull();
  });

  it("can't be turned into someone else's by updating the profile", async () => {
    const { jwt } = await callbacks();
    const [me, other] = [await makeUser(), await makeUser()];
    const token = (await jwt({ token: {}, user: { email: me.email } }))!;
    const updated = await jwt({
      token,
      trigger: "update",
      session: { id: other.id, email: other.email, name: "Me" },
    });
    expect(updated).toMatchObject({ id: me.id, name: "Me" });
  });

  it("start from Google only for an address Google has checked", async () => {
    const { signIn } = await callbacks();
    const email = newEmail().toLowerCase();
    const google = { user: { email }, account: { provider: "google" } };
    expect(await signIn({ ...google, profile: { email_verified: false } })).toBe(false);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    expect(await signIn({ ...google, profile: { email_verified: true } })).toBe(true);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("are needed for every page but signing in and invites", async () => {
    const { authorized } = await callbacks();
    const visit = (path: string, auth: unknown = null) =>
      authorized({ auth, request: { nextUrl: new URL(path, "http://localhost") } });
    for (const path of ["/login", "/signup", "/join/abc", "/api/signup"]) expect(visit(path)).toBe(true);
    for (const path of ["/", "/books/1", "/recipes/1", "/settings/account", "/app-sign-in"]) {
      expect(visit(path)).toBe(false);
      expect(visit(path, { user: { id: "1" } })).toBe(true);
    }
  });
});
