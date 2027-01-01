// A tab opened before a deploy asks for script files that the new deploy no
// longer has, and the page it was opening fails. Loading the page afresh fixes
// it, so app/error.tsx does that once before showing an error.

const RELOADED_AT_KEY = "treesdb:reloaded-for-missing-chunk";
/** A second failure this soon means reloading didn't help. */
const RETRY_AFTER_MS = 60_000;

export function isMissingChunkError(error: { name?: string; message?: string }): boolean {
  return error.name === "ChunkLoadError" || /failed to load chunk|loading (css )?chunk .* failed/i.test(error.message ?? "");
}

/** Whether to reload for this error. False without working storage: a loop would be worse than the error page. */
export function shouldReloadFor(
  error: { name?: string; message?: string },
  storage: () => Pick<Storage, "getItem" | "setItem">,
  now: number,
): boolean {
  if (!isMissingChunkError(error)) return false;
  try {
    const last = Number(storage().getItem(RELOADED_AT_KEY) ?? 0);
    if (now - last < RETRY_AFTER_MS) return false;
    storage().setItem(RELOADED_AT_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
