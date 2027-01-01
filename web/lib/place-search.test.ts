import { afterEach, describe, expect, it, vi } from "vitest";
import { countySearchText, parsePlace, placeSearchUrl, searchPlace } from "./place-search";

const house = { lat: "42.4433", lon: "-76.5", display_name: "1 Oak St, Ithaca", boundingbox: ["42.4432", "42.4434", "-76.5001", "-76.4999"] };
const county = { lat: "42.45", lon: "-76.47", display_name: "Tompkins County", boundingbox: ["42.26", "42.63", "-76.70", "-76.24"] };

afterEach(() => vi.unstubAllGlobals());

describe("placeSearchUrl", () => {
  it("favours the area in view", () => {
    const params = new URL(placeSearchUrl("Oak St & Main", [-80, 40, -72, 45])).searchParams;
    expect(params.get("q")).toBe("Oak St & Main");
    expect(params.get("viewbox")).toBe("-80.50,39.50,-71.50,45.50");
  });
  it("still sends a usable area when zoomed in on a street", () => {
    const params = new URL(placeSearchUrl("x", [-73.988, 40.747, -73.983, 40.75])).searchParams;
    expect(params.get("viewbox")).toBe("-74.49,40.25,-73.48,41.25");
  });
  it("leaves out an area that crosses the date line", () => {
    expect(new URL(placeSearchUrl("x", [172, 51, 230, 71])).searchParams.has("viewbox")).toBe(false);
  });
});

describe("parsePlace", () => {
  it("treats an address as a point and a county as an area", () => {
    expect(parsePlace([house])).toMatchObject({ lat: 42.4433, lng: -76.5, isPoint: true });
    expect(parsePlace([county])).toMatchObject({ isPoint: false, bounds: [-76.7, 42.26, -76.24, 42.63] });
  });
  it("shortens a long name at a comma", () => {
    const display_name = "Empire State Building, 350, 5th Avenue, Koreatown, Manhattan Community Board 5, New York County, New York";
    expect(parsePlace([{ ...house, display_name }])?.name).toBe("Empire State Building, 350, 5th Avenue, Koreatown, Manhattan Community Board 5...");
  });
  it("finds nothing in an empty or unexpected answer", () => {
    for (const body of [[], {}, null, [{ lat: "x" }]]) expect(parsePlace(body)).toBeNull();
  });
});

describe("searchPlace", () => {
  it("doesn't ask twice for the same text", async () => {
    const fetchMock = vi.fn(async () => Response.json([house]));
    vi.stubGlobal("fetch", fetchMock);
    await searchPlace("1 Oak St", null);
    expect((await searchPlace(" 1  oak st ", null))?.name).toBe("1 Oak St, Ithaca");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("throws when the service refuses, and doesn't remember that", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 429 })));
    await expect(searchPlace("2 Oak St", null)).rejects.toThrow("429");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    expect(await searchPlace("2 Oak St", null)).toBeNull();
  });
});

describe("countySearchText", () => {
  it.each([
    ["Tompkins", "New York (US)", "Tompkins County, New York"],
    ["Orleans Parish", "Louisiana (US)", "Orleans Parish, Louisiana"],
    ["Baltimore City", "Maryland (US)", "Baltimore City, Maryland"],
    ["Algoma", "Ontario (CA)", "Algoma, Ontario"],
    ["", "New York (US)", ""],
  ])("%s, %s", (c, s, expected) => expect(countySearchText(c, s)).toBe(expected));
});
