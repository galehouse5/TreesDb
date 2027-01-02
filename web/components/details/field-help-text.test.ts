import { describe, expect, it } from "vitest";
import { ruckerHelp, treeScoreHelp } from "./field-help-text";

describe("why a score is missing (D-046)", () => {
  it("says nothing when there is a value", () => {
    expect(ruckerHelp("height", 10, 109.6, 14).missing).toBeUndefined();
    expect(treeScoreHelp("TDI2", 1.37, { height: true, girth: true, crownSpread: false }).missing).toBeUndefined();
  });

  it("counts the species for a site or state", () => {
    expect(ruckerHelp("height", 20, null, 14).missing).toBe("Missing here because only 14 species are recorded.");
    expect(ruckerHelp("girth", 5, null, 1).missing).toBe("Missing here because only 1 species is recorded.");
    expect(ruckerHelp("girth", 5, null, 5).missing).toBe("Missing here because it needs at least 5 species.");
  });

  it("names the measurements a tree lacks", () => {
    const heightOnly = { height: true, girth: false, crownSpread: false };
    expect(treeScoreHelp("TDI2", null, heightOnly).missing).toBe("Missing here because it needs a girth.");
    expect(treeScoreHelp("TDI3", null, heightOnly).missing).toBe("Missing here because it needs a girth and crown spread.");
    expect(treeScoreHelp("TDI3", null, { height: true, girth: true, crownSpread: true }).missing).toBe(
      "Missing here because there isn't enough data.",
    );
  });
});
