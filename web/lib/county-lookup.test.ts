import { afterEach, describe, expect, it, vi } from "vitest";
import { countyName, lookUpCounty } from "./county-lookup";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn(async (url: string) => (void url, Response.json(body, { status })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("countyName", () => {
  it.each([
    [{ GEOID: "42125", BASENAME: "Washington", NAME: "Washington County" }, "Washington"],
    [{ GEOID: "22071", BASENAME: "Orleans", NAME: "Orleans Parish" }, "Orleans Parish"],
    [{ GEOID: "24005", BASENAME: "Baltimore", NAME: "Baltimore County" }, "Baltimore"],
    [{ GEOID: "24510", BASENAME: "Baltimore", NAME: "Baltimore city" }, "Baltimore City"],
    [{ GEOID: "51510", BASENAME: "Alexandria", NAME: "Alexandria city" }, "Alexandria"],
  ])("%o -> %s", (county, expected) => {
    expect(countyName(county)).toBe(expected);
  });
});

describe("lookUpCounty", () => {
  it("sends only the rounded point and returns the county", async () => {
    const fetchMock = stubFetch({
      result: { geographies: { Counties: [{ GEOID: "42125", BASENAME: "Washington", NAME: "Washington County" }] } },
    });
    expect(await lookUpCounty(40.189812345, -80.040412345)).toBe("Washington");
    const params = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(params.get("x")).toBe("-80.0404");
    expect(params.get("y")).toBe("40.1898");
    expect([...params.keys()].sort()).toEqual(["benchmark", "format", "layers", "vintage", "x", "y"]);
  });

  it("is null outside the US", async () => {
    stubFetch({ result: { geographies: {} } });
    expect(await lookUpCounty(43.7, -79.4)).toBeNull();
  });

  it("throws when the service answers with an error", async () => {
    stubFetch({ errors: ["down"] }, 503);
    await expect(lookUpCounty(40, -80)).rejects.toThrow("503");
  });
});
