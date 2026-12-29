import { describe, expect, it } from "vitest";
import { firstParam, parseBoolParam, parseId } from "./request-params";

describe("parseId", () => {
  it.each([["1", 1], ["2147483647", 2147483647], ["007", 7]])("accepts %s", (raw, id) => {
    expect(parseId(raw)).toBe(id);
  });
  it.each(["0", "-1", "1.5", "1e3", "abc", "", " 1", "2147483648", "99999999999", undefined])("rejects %s", (raw) => {
    expect(parseId(raw)).toBeNull();
  });
});

describe("firstParam", () => {
  it("takes the first value and drops NUL", () => {
    expect(firstParam(["a\0b", "c"])).toBe("ab");
    expect(firstParam(undefined)).toBeUndefined();
  });
});

describe("parseBoolParam", () => {
  it("ignores case and anything that isn't true or false", () => {
    expect(parseBoolParam("True")).toBe(true);
    expect(parseBoolParam("FALSE")).toBe(false);
    expect(parseBoolParam("1")).toBeUndefined();
  });
});
