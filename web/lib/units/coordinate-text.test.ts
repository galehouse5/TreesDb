import { describe, expect, it } from "vitest";
import { toLegacyCoordinates } from "./coordinate-text";
import { CoordinatesFormat, parseCoordinates } from "./parse-coordinates";
import { DistanceFormat, parseDistance, parseElevation } from "./parse";

describe("parseCoordinates reads what phones, GPS units and map sites print", () => {
  it.each([
    [`41°29'57.6"N 81°41'39.7"W`, 41.49933, -81.69436],
    ["41°29′57″ N  81°41′39″ W", 41.49917, -81.69417],
    ["41.49932° N, 81.69437° W", 41.49932, -81.69437],
    ["41.49932 N 81.69437 W", 41.49932, -81.69437],
    ["N 41° 29.959 W 081° 41.662", 41.49932, -81.69437],
    ["N41 29.959, W81 41.662", 41.49932, -81.69437],
    ["81.69437 W, 41.49932 N", 41.49932, -81.69437],
    ["(41.49932, -81.69437)", 41.49932, -81.69437],
    ["41.49932 -81.69437", 41.49932, -81.69437],
    ["41.49932; -81.69437", 41.49932, -81.69437],
    ["41.49932, \u221281.69437", 41.49932, -81.69437],
    ["41 29.959 -81 41.662", 41.49932, -81.69437],
    ["Lat: 41.49932, Long: -81.69437", 41.49932, -81.69437],
    ["33.5 S, 151.2 E", -33.5, 151.2],
    ["41.49932, -81.69437 W", 41.49932, -81.69437],
    ["https://www.google.com/maps/@41.49932,-81.69437,15z", 41.49932, -81.69437],
    ["https://www.google.com/maps/place/X/@40.1,-80.1,17z/data=!3m1!8m2!3d41.49932!4d-81.69437", 41.49932, -81.69437],
    ["https://maps.apple.com/?ll=41.49932%2C-81.69437&q=Pin", 41.49932, -81.69437],
    ["https://www.openstreetmap.org/#map=15/41.49932/-81.69437", 41.49932, -81.69437],
    ["geo:41.49932,-81.69437", 41.49932, -81.69437],
  ])("%s", (text, lat, lng) => {
    const parsed = parseCoordinates(text);
    if (text.endsWith("-81.69437 W")) {
      // One hemisphere letter only: too unclear to guess.
      expect(parsed.inputFormat).toBe(CoordinatesFormat.Invalid);
      return;
    }
    expect(parsed.latitude.totalDegrees).toBeCloseTo(lat, 4);
    expect(parsed.longitude.totalDegrees).toBeCloseTo(lng, 4);
    expect(parsed.inputFormat).not.toBe(CoordinatesFormat.Invalid);
  });

  it.each([
    "somewhere",
    "41.5 N",
    "-41.5 N, 81.6 W",
    "41.5 N, 81.6 N",
    `41° 30" N, 81° 41" W`,
    "41,49932, -81,69437",
    "https://maps.app.goo.gl/AbCdEf",
    "41 29 57 12, -81 41",
    "",
  ])("leaves %j alone", (text) => {
    expect(toLegacyCoordinates(text)).toBeNull();
  });
});

describe("measurements typed on a phone", () => {
  it("accepts curly quotes and capitals", () => {
    expect(parseDistance("98\u2019 6\u201D")).toEqual(parseDistance(`98' 6"`));
    expect(parseDistance("98\u2032 6\u2033").inputFormat).toBe(DistanceFormat.FeetDecimalInches);
    expect(parseDistance("30 M")).toEqual(parseDistance("30 m"));
  });
  it("accepts a thousands comma in elevations", () => {
    expect(parseElevation("1,200 ft").feet).toBe(1200);
  });
});
