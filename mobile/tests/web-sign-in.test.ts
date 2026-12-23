import { createHash } from "node:crypto";
import * as WebBrowser from "expo-web-browser";
import { signInOnWebsite } from "~/lib/web-sign-in";
import { fakeSite, SESSION } from "./helpers";

const open = jest.mocked(WebBrowser.openAuthSessionAsync);
const returns = (url: string) => open.mockResolvedValue({ type: "success", url });

beforeEach(() => open.mockReset());

it("trades the site's code for a session, using a secret the site never saw", async () => {
  const site = fakeSite({ "POST session/exchange": SESSION });
  returns("recipebox://signed-in?code=a%2Bb");
  await expect(signInOnWebsite("google")).resolves.toEqual(SESSION);

  const [url, returnTo] = open.mock.calls[0];
  expect(returnTo).toBe("recipebox://signed-in");
  const page = new URL(url);
  expect(page.searchParams.get("provider")).toBe("google");
  const challenge = page.searchParams.get("callbackUrl")!.match(/^\/app-sign-in\?challenge=([\w-]{43})$/)![1];

  const { code, verifier } = site.calls[0].body as { code: string; verifier: string };
  expect(code).toBe("a+b");
  expect(verifier).toHaveLength(64);
  expect(url).not.toContain(verifier);
  expect(createHash("sha256").update(verifier).digest("base64url")).toBe(challenge);
});

it("uses a new secret every time", async () => {
  const site = fakeSite({ "POST session/exchange": SESSION });
  returns("recipebox://signed-in?code=x");
  await signInOnWebsite("google");
  await signInOnWebsite("create-account");
  const [a, b] = site.calls.map((c) => (c.body as { verifier: string }).verifier);
  expect(a).not.toBe(b);
  expect(open.mock.calls[1][0]).toContain("/signup?");
});

it("does nothing when the page is closed or comes back without a code", async () => {
  const site = fakeSite({});
  open.mockResolvedValue({ type: "cancel" } as Awaited<ReturnType<typeof WebBrowser.openAuthSessionAsync>>);
  await expect(signInOnWebsite("google")).resolves.toBeNull();
  returns("recipebox://signed-in?error=x");
  await expect(signInOnWebsite("google")).resolves.toBeNull();
  expect(site.calls).toEqual([]);
});
