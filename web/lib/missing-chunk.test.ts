import { describe, expect, it } from "vitest";
import { shouldReloadFor } from "./missing-chunk";

function fakeStorage() {
  const values = new Map<string, string>();
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) };
}
const chunkError = { name: "ChunkLoadError", message: "Failed to load chunk /_next/static/chunks/a.js from module 1" };
const NOW = 1_800_000_000_000;

describe("shouldReloadFor", () => {
  it("reloads once for a missing script file, then lets the error show", () => {
    const storage = fakeStorage();
    expect(shouldReloadFor(chunkError, () => storage, NOW)).toBe(true);
    expect(shouldReloadFor(chunkError, () => storage, NOW + 5_000)).toBe(false);
    expect(shouldReloadFor(chunkError, () => storage, NOW + 120_000)).toBe(true);
  });

  it("leaves other errors alone", () => {
    expect(shouldReloadFor(new Error("boom"), fakeStorage, NOW)).toBe(false);
  });

  it("doesn't reload when storage is blocked", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    expect(shouldReloadFor(chunkError, blocked, NOW)).toBe(false);
  });
});
