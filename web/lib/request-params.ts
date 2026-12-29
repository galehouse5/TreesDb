/** Readers for values that arrive in a URL: route ids and query-string params. */

const MAX_ID = 2_147_483_647; // Postgres `integer`, the type of every id column

/** A positive database id, or null for anything else (words, decimals, numbers too large for the column). */
export function parseId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,10}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 && id <= MAX_ID ? id : null;
}

/** First value of a query param. NUL is dropped because Postgres rejects it in text. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.replaceAll("\0", "");
}

/** "true"/"false" in any case; anything else counts as absent. */
export function parseBoolParam(value: string | undefined): boolean | undefined {
  const lower = value?.toLowerCase();
  return lower === "true" ? true : lower === "false" ? false : undefined;
}

export function parseNumberParam(value: string | undefined): number | undefined {
  return value !== undefined ? Number(value) : undefined;
}
