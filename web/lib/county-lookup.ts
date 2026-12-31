// Finds the US county at a point with the Census Bureau's free geocoder, which
// needs no key (D-039). Only the coordinates are sent, rounded to about 10 m.

// The 2020 counties, not the current ones: in 2022 the Census replaced
// Connecticut's counties with planning regions, which nobody uses for trees.
const LOOKUP_URL =
  "https://geocoding.geo.census.gov/geocoder/geographies/coordinates" +
  "?benchmark=Public_AR_Current&vintage=Census2020_Current&layers=Counties&format=json";

const TIMEOUT_MS = 5000;

/** Independent cities that share their name with a county in the same state. */
const CITIES_NAMED_LIKE_COUNTIES = new Set([
  "24510", // Baltimore
  "29510", // St. Louis
  "51600", // Fairfax
  "51620", // Franklin
  "51760", // Richmond
  "51770", // Roanoke
]);

interface CensusCounty {
  GEOID: string;
  /** "Orleans" */
  BASENAME: string;
  /** "Orleans Parish" */
  NAME: string;
}

/** The name as existing sites write it: "Hartford", "Orleans Parish", "Baltimore City". */
export function countyName(county: CensusCounty): string {
  if (CITIES_NAMED_LIKE_COUNTIES.has(county.GEOID)) return `${county.BASENAME} City`;
  return county.NAME.endsWith(" Parish") ? county.NAME : county.BASENAME;
}

/** Null outside the US. Throws when the service can't be reached or answers with an error. */
export async function lookUpCounty(latitude: number, longitude: number): Promise<string | null> {
  const url = `${LOOKUP_URL}&x=${longitude.toFixed(4)}&y=${latitude.toFixed(4)}`;
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Census geocoder answered ${response.status}`);
  const body = (await response.json()) as { result?: { geographies?: { Counties?: CensusCounty[] } } };
  const county = body.result?.geographies?.Counties?.[0];
  return county ? countyName(county) : null;
}
