import { describe, expect, it } from "vitest";
import { likeAnywhereMatcher } from "./browse-grids.sql";

describe("likeAnywhereMatcher (ILIKE '%filter%')", () => {
  it.each([
    ["oak", "White Oak", true],
    ["OAK", "White oak", true],
    ["w%k", "White Oak", true],
    ["oak%white", "White Oak", false],
    ["wh_te", "White Oak", true],
    ["_", "", false],
    ["%", "", true],
    ["a_a", "xaaya", true],
    ["a%a%a", "aa", false],
    ["(red)", "Maple (Red)", true],
    [".*", "White Oak", false],
  ])("%s on %s -> %s", (filter, text, expected) => {
    expect(likeAnywhereMatcher(filter)(text)).toBe(expected);
  });

  it("stays fast on a filter built to backtrack", () => {
    const matches = likeAnywhereMatcher(`${"%a_".repeat(200)}!`);
    const start = performance.now();
    for (let i = 0; i < 760; i++) matches("a".repeat(100));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
