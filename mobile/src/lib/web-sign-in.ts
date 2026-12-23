import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import type { AppSession } from "@/lib/app-api-types";
import { request, SITE_URL } from "~/lib/api";

const RETURN_URL = "recipebox://signed-in";

/**
 * Sign in on the website, which also offers Google and creating an account.
 * Returns null if the person closed the page. The site only sees a hash of
 * `verifier`, so nobody else can use the code it sends back.
 */
export async function signInOnWebsite(): Promise<AppSession | null> {
  const verifier = Array.from(Crypto.getRandomBytes(32), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const result = await WebBrowser.openAuthSessionAsync(
    `${SITE_URL}/app-sign-in?challenge=${challenge}`,
    RETURN_URL,
  );
  if (result.type !== "success") return null;
  const code = result.url.match(/[?&]code=([^&#]+)/)?.[1];
  if (!code) return null;
  return request<AppSession>("session/exchange", {
    body: { code: decodeURIComponent(code), verifier },
  });
}
