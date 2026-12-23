import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect } from "vitest";
import { assertPublicUrl, BlockedUrlError, fetchPublicPage, isPublicAddress } from "@/lib/safe-fetch";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "172.15.0.1", "172.32.0.1", "192.169.0.1", "2606:4700::1111"])(
    "allows %s",
    (ip) => expect(isPublicAddress(ip)).toBe(true),
  );
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1", "fd00::1",
    "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense",
  ])("blocks %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe("assertPublicUrl", () => {
  it.each([
    "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]:3000/",
    "http://[::ffff:127.0.0.1]/", "file:///etc/passwd", "ftp://example.com/",
  ])("blocks %s", (url) => {
    expect(() => assertPublicUrl(new URL(url))).toThrow(BlockedUrlError);
  });
  it("allows an ordinary site", () => {
    expect(() => assertPublicUrl(new URL("https://example.com/recipe"))).not.toThrow();
  });
});

describe("fetchPublicPage", () => {
  it("refuses a hostname that resolves to this machine, without connecting", async () => {
    let hits = 0;
    const server = createServer((_, res) => {
      hits++;
      res.end("secret");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    await expect(fetchPublicPage(`http://localhost:${port}/`, {})).rejects.toThrow(BlockedUrlError);
    expect(hits).toBe(0);
    server.close();
  });
});
