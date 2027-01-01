// Address and place search for the coordinate picker (D-040), using
// OpenStreetMap's Nominatim. Its usage policy shapes this file:
// https://operations.osmfoundation.org/policies/nominatim/
//  - at most one request a second across the whole site, so a search is only
//    sent when someone presses Search. Never search while they type.
//  - the site must identify itself: the browser's Referer header does that,
//    which is why the browser sends the request and not our server.
//  - results are kept, so repeating a search doesn't ask again.
//  - "OpenStreetMap contributors" is credited beside the result.
//  - the service must be replaceable: NEXT_PUBLIC_PLACE_SEARCH_URL.

const SEARCH_URL = process.env.NEXT_PUBLIC_PLACE_SEARCH_URL || "https://nominatim.openstreetmap.org/search";
const MIN_INTERVAL_MS = 1_100;
/** Results wider than this (about 2 km) are areas: show them, but don't drop a pin in the middle. */
const MAX_PIN_SPAN_DEGREES = 0.02;
/** Zoomed in on a street, the area in view says little about the next search, and
 * Nominatim refuses one that rounds to nothing. So look around it as well. */
const NEARBY_DEGREES = 0.5;
/** OpenStreetMap names list every district and county: keep the start. */
const MAX_NAME_LENGTH = 80;

/** west, south, east, north */
export type Bounds = [number, number, number, number];

export interface Place {
  name: string;
  lat: number;
  lng: number;
  bounds: Bounds | null;
  /** Small enough (a building, a street address) that its centre is a useful pin. */
  isPoint: boolean;
}

/** `near` favours places in that area without excluding others. */
export function placeSearchUrl(query: string, near: Bounds | null): string {
  const url = new URL(SEARCH_URL);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  if (near) {
    const west = near[0] - NEARBY_DEGREES;
    const south = Math.max(near[1] - NEARBY_DEGREES, -90);
    const east = near[2] + NEARBY_DEGREES;
    const north = Math.min(near[3] + NEARBY_DEGREES, 90);
    if (west >= -180 && east <= 180) {
      url.searchParams.set("viewbox", [west, south, east, north].map((n) => n.toFixed(2)).join(","));
    }
  }
  return url.toString();
}

function shortName(name: string): string {
  if (name.length <= MAX_NAME_LENGTH) return name;
  const cut = name.lastIndexOf(",", MAX_NAME_LENGTH);
  return `${name.slice(0, cut > 0 ? cut : MAX_NAME_LENGTH)}...`;
}

export function parsePlace(body: unknown): Place | null {
  const first = Array.isArray(body) ? (body[0] as Record<string, unknown> | undefined) : undefined;
  if (!first) return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // Nominatim's order: south, north, west, east.
  const box = Array.isArray(first.boundingbox) ? first.boundingbox.map(Number) : [];
  const bounds: Bounds | null =
    box.length === 4 && box.every(Number.isFinite) ? [box[2], box[0], box[3], box[1]] : null;
  const span = bounds ? Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]) : 0;
  return { name: shortName(String(first.display_name ?? "")), lat, lng, bounds, isPoint: span <= MAX_PIN_SPAN_DEGREES };
}

const found = new Map<string, Place | null>();
let lastRequestAt = 0;

/** Null when nothing matches. Throws when the service can't be reached. */
export async function searchPlace(query: string, near: Bounds | null): Promise<Place | null> {
  const key = query.trim().toLowerCase().replace(/\s+/g, " ");
  const known = found.get(key);
  if (known !== undefined) return known;
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  lastRequestAt = Date.now() + Math.max(0, wait);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  const response = await fetch(placeSearchUrl(query.trim(), near), { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Place search answered ${response.status}`);
  const place = parsePlace(await response.json());
  found.set(key, place);
  return place;
}

/** What to offer in the search box for a site that has a county but no coordinates yet. */
export function countySearchText(county: string, stateLabel: string): string {
  const name = county.trim();
  if (!name) return "";
  const [, state = stateLabel.trim(), country = ""] = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(stateLabel) ?? [];
  const needsSuffix = country === "US" && !/\b(county|parish|city|borough|municipality|census area)$/i.test(name);
  return [needsSuffix ? `${name} County` : name, state].filter(Boolean).join(", ");
}
