import { lookup as dnsLookup } from "node:dns";
import { BlockList, isIP } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

/**
 * Fetches a page from a URL someone typed in, without letting it reach
 * private addresses (this machine, the hosting network, cloud metadata).
 * The address is checked as the connection is made, so a hostname that
 * resolves differently the second time can't get around it.
 */

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 10 * 1024 * 1024;

export class BlockedUrlError extends Error {
  constructor() {
    super("That link can't be imported. Use a public web address.");
    this.name = "BlockedUrlError";
  }
}

const blockedV4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3], // multicast, reserved and broadcast
] as const) {
  blockedV4.addSubnet(net, prefix, "ipv4");
}

// Only 2000::/3 is public, minus ranges that are special or wrap an IPv4 address.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
blockedV6.addSubnet("2001::", 23, "ipv6");
blockedV6.addSubnet("2001:db8::", 32, "ipv6");
blockedV6.addSubnet("2002::", 16, "ipv6");
blockedV6.addSubnet("3fff::", 20, "ipv6");

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !blockedV4.check(address, "ipv4");
  if (version === 6) {
    return publicV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
  }
  return false;
}

const agent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err, "", 0);
        if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
          return callback(new BlockedUrlError(), "", 0);
        }
        if (options.all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
      });
    },
  },
});

/** Checks what can be told from the URL alone. IP hosts never reach `lookup`. */
export function assertPublicUrl(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new BlockedUrlError();
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw new BlockedUrlError();
}

export async function fetchPublicPage(
  start: string,
  headers: Record<string, string>,
): Promise<{ ok: boolean; status: number; html: string }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(start);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertPublicUrl(url);
    let res;
    try {
      res = await undiciFetch(url, { headers, redirect: "manual", signal, dispatcher: agent });
    } catch (err) {
      const cause = (err as Error).cause;
      throw cause instanceof BlockedUrlError ? cause : err;
    }

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      return { ok: false, status: res.status, html: "" };
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) throw new Error("Page is too large");
      chunks.push(chunk);
    }
    return { ok: true, status: res.status, html: new TextDecoder().decode(Buffer.concat(chunks)) };
  }
  throw new Error("Too many redirects");
}
