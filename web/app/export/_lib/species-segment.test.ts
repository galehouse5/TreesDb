import { describe, expect, it } from "vitest";
import { parseSpeciesSegment } from "./species-segment";

describe("parseSpeciesSegment", () => {
  it("parses a normal {bn} ({cn}) segment", () => {
    expect(parseSpeciesSegment("Quercus alba (White Oak)")).toEqual({
      botanicalName: "Quercus alba",
      commonName: "White Oak",
    });
  });

  it("keeps parentheses inside the common name", () => {
    expect(parseSpeciesSegment("Vitis labrusca (Northern Fox Grape (Vine))")).toEqual({
      botanicalName: "Vitis labrusca",
      commonName: "Northern Fox Grape (Vine)",
    });
  });

  it("returns null when there is no ' (' at all", () => {
    expect(parseSpeciesSegment("Quercus alba")).toBeNull();
  });

  it("returns null when the segment doesn't end with ')'", () => {
    expect(parseSpeciesSegment("Quercus alba (White Oak")).toBeNull();
  });
});
