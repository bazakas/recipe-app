import { describe, it, expect } from "vitest";
import { authHref, returnPath } from "@/lib/return-path";

describe("returnPath", () => {
  it.each([
    ["/join/abc", "/join/abc"],
    ["/books/1?q=a#top", "/books/1?q=a#top"],
    ["http://localhost:3000/recipes/1", "/recipes/1"],
    ["https://evil.com/phish", "/phish"],
    ["//evil.com", "/"],
    ["https://a.com//evil.com", "/evil.com"],
    ["/\\evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["", "/"],
    [null, "/"],
  ])("%s -> %s", (input, expected) => {
    expect(returnPath(input)).toBe(expected);
  });
});

describe("authHref", () => {
  it("carries the path through", () => {
    expect(authHref("/login", "/join/abc")).toBe("/login?callbackUrl=%2Fjoin%2Fabc");
    expect(authHref("/signup", "/")).toBe("/signup");
  });
});
