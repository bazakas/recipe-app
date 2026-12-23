import { describe, it, expect } from "vitest";
import { countTags, mergeTags, parseTags, toggleTag } from "@/lib/tags";

describe("tags", () => {
  it("tidies what's typed and drops repeats", () => {
    expect(parseTags(" Weeknight,  #Make   ahead,,weeknight ")).toEqual(["weeknight", "make ahead"]);
    expect(parseTags("")).toEqual([]);
  });
  it("limits how many and how long", () => {
    expect(parseTags(Array.from({ length: 30 }, (_, i) => `t${i}`).join(","))).toHaveLength(20);
    expect(parseTags("x".repeat(50))[0]).toHaveLength(30);
  });
  it("merges without repeats", () => {
    expect(mergeTags(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });
  it("lists the most used first", () => {
    expect(countTags([{ tags: ["b", "a"] }, { tags: ["b"] }])).toEqual(["b", "a"]);
  });
  it("toggles a tag in the typed list", () => {
    expect(toggleTag("soup", "vegan")).toBe("soup, vegan");
    expect(toggleTag("soup, vegan", "soup")).toBe("vegan");
  });
});
