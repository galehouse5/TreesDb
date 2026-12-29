import { describe, expect, it } from "vitest";
import { sameOriginPath } from "./same-origin-path";

describe("sameOriginPath", () => {
  it.each(["/map", "/import/12/sites?edit=3#form", "/search?term=a%20b"])("keeps %s", (path) => {
    expect(sameOriginPath(path)).toBe(path);
  });

  it.each([
    "",
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/\n\\evil.com",
    "/..//evil.com",
    "/../\\evil.com",
    "/.//evil.com",
    "https://evil.com/map",
    "https:evil.com",
    "javascript:alert(1)",
  ])("rejects %j", (candidate) => {
    expect(sameOriginPath(candidate)).toBeNull();
  });

  it("accepts an absolute URL only on the given origin", () => {
    expect(sameOriginPath("https://trees.example/species?page=2", "https://trees.example/api/units")).toBe("/species?page=2");
    expect(sameOriginPath("https://trees.example//evil.com", "https://trees.example/api/units")).toBeNull();
    expect(sameOriginPath("https://evil.com/species", "https://trees.example/api/units")).toBeNull();
  });
});
