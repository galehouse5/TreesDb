// Parses the `{botanicalName} ({commonName})` segment of the legacy-shaped
// export URLs. The split balances parentheses, so "Vitis labrusca (Northern
// Fox Grape (Vine))" exports that species' trees; legacy split on the last
// " (" and served an empty file (D-033).
import { splitSpeciesRouteSegmentBalanced } from "@/lib/url-equivalence";

export interface ParsedSpeciesSegment {
  botanicalName: string;
  commonName: string;
}

/** Null when the segment isn't in that shape, which callers treat as a 404. */
export function parseSpeciesSegment(raw: string): ParsedSpeciesSegment | null {
  const parts = splitSpeciesRouteSegmentBalanced(raw.replaceAll("\0", ""));
  return parts && { botanicalName: parts.scientificName, commonName: parts.commonName };
}
