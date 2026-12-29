import { describe, expect, it } from "vitest";
import { parseDistance, parseElevation } from "./parse";
import { parseCoordinates } from "./parse-coordinates";
import { coordinatesToEditableText, distanceToEditableText, elevationToEditableText } from "./editable-text";

describe("reopening a saved field keeps the unit and the exact value", () => {
  it.each([
    ["100'", "100'"],
    ["12.5", "12.5'"],
    ["8' 7''", "8' 7''"],
    ["8' 6\"", "8' 6''"],
    ["8' 6.25''", "8' 6.25''"],
    ["100' 0''", "100' 0''"],
    ["102\"", "102''"],
    ["77.3''", "77.3''"],
    ["30.48 m", "30.48 m"],
    ["33.35 yd", "33.35 yd"],
    ["250 cm", "250 cm"],
    ["0'", "0'"],
  ])("distance %s -> %s", (typed, expected) => {
    const saved = parseDistance(typed);
    const text = distanceToEditableText(saved.feet, saved.inputFormat);
    expect(text).toBe(expected);
    expect(parseDistance(text)).toEqual(saved);
  });

  it("is a no-op for every 0.1 step in each unit", () => {
    for (const unit of ["'", "''", " m", " yd", " cm"]) {
      for (let i = 1; i <= 4000; i++) {
        const saved = parseDistance(`${(i / 10).toFixed(1)}${unit}`);
        expect(parseDistance(distanceToEditableText(saved.feet, saved.inputFormat))).toEqual(saved);
      }
    }
    for (let i = 0; i < 6000; i++) {
      const saved = parseDistance(`${Math.floor(i / 120)}' ${((i % 120) / 10).toFixed(1)}''`);
      expect(parseDistance(distanceToEditableText(saved.feet, saved.inputFormat))).toEqual(saved);
    }
  });

  it.each(["780", "820.2 ft", "250 m", "300.5 yd"])("elevation %s", (typed) => {
    const saved = parseElevation(typed);
    expect(parseElevation(elevationToEditableText(saved.feet, saved.inputFormat))).toEqual(saved);
  });

  it.each([
    ["41 29.959, -81 41.662", "41 29.959, -081 41.662"],
    ["42.9, -76.5", "42.90000, -076.50000"],
    ["41 29 57.5, -81 41 39", "41 29 57.5, -081 41 39.0"],
    ["42 54.1234, -76 30.4567", undefined],
    ["-0 30.5, -0 15 20.25", undefined],
  ])("coordinates %s", (typed, expected) => {
    const saved = parseCoordinates(typed);
    const text = coordinatesToEditableText(
      saved.latitude.totalDegrees,
      saved.latitude.inputFormat,
      saved.longitude.totalDegrees,
      saved.longitude.inputFormat,
    );
    if (expected) expect(text).toBe(expected);
    expect(parseCoordinates(text)).toEqual(saved);
  });
});
