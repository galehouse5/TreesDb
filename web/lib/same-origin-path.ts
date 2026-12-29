/**
 * Turns a caller-supplied redirect target into a path on this site, or null
 * if it could lead anywhere else.
 *
 * Resolved with the URL parser, because browsers read `/\evil.com` and
 * `/<tab>/evil.com` as `//evil.com`. The resolved path is checked again:
 * `/..//evil.com` stays on this origin but comes out as `//evil.com`.
 *
 * `base` is needed only to accept absolute URLs (e.g. a Referer header).
 */
export function sameOriginPath(candidate: string | null | undefined, base = "http://same-origin.invalid"): string | null {
  if (!candidate) return null;
  try {
    const url = new URL(candidate, base);
    if (url.origin !== new URL(base).origin || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
