import { describe, expect, it } from "vitest";
import { createVisitorLimit, visitorKey } from "./visitor-limit";

const key = (headers: Record<string, string>) => visitorKey(new Headers(headers));

describe("visitorKey", () => {
  it("uses the address the host reports", () => {
    expect(key({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" })).toBe("203.0.113.7");
    expect(key({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" })).toBe("198.51.100.1");
    expect(key({})).toBeNull();
  });

  it("treats one IPv6 network as one visitor", () => {
    const one = key({ "x-real-ip": "2001:db8:1:2:aaaa::1" });
    expect(one).toBe("2001:db8:1:2");
    expect(key({ "x-real-ip": "2001:0db8:0001:0002:bbbb:0:0:9" })).toBe(one);
    expect(key({ "x-real-ip": "2001:db8:1:3::1" })).not.toBe(one);
    expect(key({ "x-real-ip": "2001:db8::1" })).toBe("2001:db8:0:0");
    expect(key({ "x-real-ip": "::ffff:203.0.113.7" })).toBe("203.0.113.7");
  });
});

describe("createVisitorLimit", () => {
  it("stops a visitor at the limit without affecting others, then lets them back", () => {
    const allow = createVisitorLimit(2, 1000);
    expect([allow("a", 0), allow("a", 10), allow("a", 20)]).toEqual([true, true, false]);
    expect(allow("b", 20)).toBe(true);
    expect(allow("a", 999)).toBe(false);
    expect(allow("a", 1000)).toBe(true);
  });

  it("never blocks a visitor it can't identify", () => {
    const allow = createVisitorLimit(1, 1000);
    expect([allow(null, 0), allow(null, 0)]).toEqual([true, true]);
  });

  it("forgets the oldest visitor when full", () => {
    const allow = createVisitorLimit(1, 1000, 2);
    allow("a", 0);
    allow("b", 1);
    allow("c", 2);
    expect(allow("c", 3)).toBe(false);
    expect(allow("a", 3)).toBe(true);
  });
});
