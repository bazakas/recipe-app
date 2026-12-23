import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import type { AppSession } from "@/lib/app-api-types";
import { request, SITE_URL } from "~/lib/api";

const RETURN_URL = "recipebox://signed-in";

/** Where on the website to start. */
const START = {
  google: "/login?provider=google&",
  "create-account": "/signup?",
};

/**
 * Sign in with Google, or create an account, on the website. Returns null if
 * the person closed the page. The site only sees a hash of `verifier`, so nobody
 * else can use the code it sends back.
 */
export async function signInOnWebsite(
  start: keyof typeof START,
): Promise<AppSession | null> {
  const verifier = Array.from(Crypto.getRandomBytes(32), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const callbackUrl = encodeURIComponent(`/app-sign-in?challenge=${challenge}`);
  const result = await WebBrowser.openAuthSessionAsync(
    `${SITE_URL}${START[start]}callbackUrl=${callbackUrl}`,
    RETURN_URL,
  );
  if (result.type !== "success") return null;
  const code = result.url.match(/[?&]code=([^&#]+)/)?.[1];
  if (!code) return null;
  return request<AppSession>("session/exchange", {
    body: { code: decodeURIComponent(code), verifier },
  });
}
