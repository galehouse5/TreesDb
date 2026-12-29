// Stored value + `*_input_format` code -> the text an import-wizard field is
// prefilled with when a saved record is reopened.
//
// Legacy binds `Distance.ToString()` (Distance.cs:52-85) and its siblings
// into the textbox, so a value comes back in the unit it was typed in. It
// also rounds for display (whole inches, 0.1 ft), so saving again could move
// the value. Here the unit is kept and the rounding is not: each formatter
// returns the shortest text that the real parser reads back as exactly the
// stored float32, so reopen + save is a no-op. If no text reproduces the
// value (possible for data that didn't come from typed text), the closest
// one is used.
import {
  DistanceFormat,
  ElevationFormat,
  parseDistance,
  parseElevation,
} from "./parse";
import { CoordinatesFormat, parseLatitude, parseLongitude } from "./parse-coordinates";
import { FEET_PER_METER, FEET_PER_YARD, INCHES_PER_FOOT, CM_PER_M } from "./format";
import { fround } from "./float32";
import { formatLatitude, formatLongitude, type CoordinateFormat } from "../geo/coordinates";

/** Enough decimals to tell any two neighbouring float32 values apart at the magnitudes stored here. */
const MAX_DECIMALS = 9;

/** The first candidate that parses back to `target`, else the closest. */
function exactOrClosest(
  target: number,
  candidates: Iterable<string>,
  parse: (text: string) => number | null,
): string {
  let closest = "";
  let closestError = Infinity;
  for (const text of candidates) {
    const parsed = parse(text);
    if (parsed === null) continue;
    const error = Math.abs(parsed - target);
    if (error === 0) return text;
    if (error < closestError) {
      closest = text;
      closestError = error;
    }
  }
  return closest;
}

function* decimals(value: number, render: (digits: string) => string): Generator<string> {
  for (let d = 0; d <= MAX_DECIMALS; d++) yield render(trimZeros(value.toFixed(d)));
}

function trimZeros(digits: string): string {
  return digits.includes(".") ? digits.replace(/\.?0+$/, "") : digits;
}

function* feetAndInches(feet: number): Generator<string> {
  const whole = Math.floor(feet);
  const inches = (feet - whole) * INCHES_PER_FOOT;
  for (let d = 0; d <= MAX_DECIMALS; d++) {
    const digits = trimZeros(inches.toFixed(d));
    // 11.99'' rounds to 12'': carry it, so 6' 12'' never shows.
    yield Number(digits) >= 12 ? `${whole + 1}' 0''` : `${whole}' ${digits}''`;
  }
}

export function distanceToEditableText(feet: number, inputFormat: DistanceFormat): string {
  if (inputFormat === DistanceFormat.Unspecified || inputFormat === DistanceFormat.Invalid) return "";
  const target = fround(feet);
  return exactOrClosest(target, distanceCandidates(target, inputFormat), (text) => {
    const parsed = parseDistance(text);
    return parsed.inputFormat === DistanceFormat.Invalid ? null : parsed.feet;
  });
}

function distanceCandidates(feet: number, inputFormat: DistanceFormat): Generator<string> {
  switch (inputFormat) {
    case DistanceFormat.FeetDecimalInches:
      return feetAndInches(feet);
    case DistanceFormat.DecimalInches:
      return decimals(feet * INCHES_PER_FOOT, (n) => `${n}''`);
    case DistanceFormat.DecimalMeters:
      return decimals(feet / FEET_PER_METER, (n) => `${n} m`);
    case DistanceFormat.DecimalYards:
      return decimals(feet / FEET_PER_YARD, (n) => `${n} yd`);
    case DistanceFormat.DecimalCentimeters:
      return decimals((feet / FEET_PER_METER) * CM_PER_M, (n) => `${n} cm`);
    default:
      return decimals(feet, (n) => `${n}'`);
  }
}

export function elevationToEditableText(feet: number, inputFormat: ElevationFormat): string {
  if (inputFormat === ElevationFormat.Unspecified || inputFormat === ElevationFormat.Invalid) return "";
  const target = fround(feet);
  return exactOrClosest(target, elevationCandidates(target, inputFormat), (text) => {
    const parsed = parseElevation(text);
    return parsed.inputFormat === ElevationFormat.Invalid ? null : parsed.feet;
  });
}

function elevationCandidates(feet: number, inputFormat: ElevationFormat): Generator<string> {
  switch (inputFormat) {
    case ElevationFormat.DecimalMeters:
      return decimals(feet / FEET_PER_METER, (n) => `${n} m`);
    case ElevationFormat.DecimalYards:
      return decimals(feet / FEET_PER_YARD, (n) => `${n} yd`);
    default:
      return decimals(feet, (n) => `${n} ft`);
  }
}

function coordinateFormatFor(code: CoordinatesFormat): CoordinateFormat | null {
  switch (code) {
    case CoordinatesFormat.DegreesMinutesDecimalSeconds:
      return "DegreesMinutesDecimalSeconds";
    case CoordinatesFormat.DegreesDecimalMinutes:
    case CoordinatesFormat.Default:
      return "DegreesDecimalMinutes";
    case CoordinatesFormat.DecimalDegrees:
      return "DecimalDegrees";
    default:
      return null;
  }
}

/** Legacy's own text first (it is what the map picker writes too), then finer minutes/seconds. */
function* axisCandidates(degrees: number, format: CoordinateFormat, legacyText: string): Generator<string> {
  yield legacyText;
  const abs = Math.abs(degrees);
  // Sign on the text, not the whole-degrees number: legacy drops it between
  // 0 and -1 degrees ("-0 30.0" became "00 30.0").
  const sign = degrees < 0 ? "-" : "";
  const whole = Math.floor(abs);
  const minutes = (abs - whole) * 60;
  if (format === "DecimalDegrees") {
    yield* decimals(abs, (n) => `${sign}${n}`);
  } else if (format === "DegreesDecimalMinutes") {
    yield* decimals(minutes, (n) => `${sign}${whole} ${n}`);
  } else {
    const wholeMinutes = Math.floor(minutes);
    yield* decimals((minutes - wholeMinutes) * 60, (n) => `${sign}${whole} ${wholeMinutes} ${n}`);
  }
}

function axisToEditableText(degrees: number, code: CoordinatesFormat, axis: "latitude" | "longitude"): string {
  const format = coordinateFormatFor(code);
  if (!format) return "";
  const [legacyFormat, parse] =
    axis === "latitude" ? [formatLatitude, parseLatitude] : [formatLongitude, parseLongitude];
  const target = fround(degrees);
  return exactOrClosest(target, axisCandidates(target, format, legacyFormat(target, format)), (text) => {
    const parsed = parse(text);
    return parsed.inputFormat === CoordinatesFormat.Invalid ? null : parsed.totalDegrees;
  });
}

/** Each axis in its own stored format, like `Coordinates.ToString()` (Coordinates.cs:49-60). */
export function coordinatesToEditableText(
  latitude: number,
  latitudeFormat: CoordinatesFormat,
  longitude: number,
  longitudeFormat: CoordinatesFormat,
): string {
  if (latitudeFormat === CoordinatesFormat.Unspecified && longitudeFormat === CoordinatesFormat.Unspecified) return "";
  return `${axisToEditableText(latitude, latitudeFormat, "latitude")}, ${axisToEditableText(longitude, longitudeFormat, "longitude")}`;
}
