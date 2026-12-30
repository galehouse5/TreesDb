import { describe, expect, it } from "vitest";
import { matchPublished } from "./published-links";

const site = { id: 1, name: "North Grove", stateId: 5 };
const visit = { siteId: 100, name: "North Grove", stateId: 5 };
const size = (height: number) => ({ height, girth: 0, crownSpread: 0 });

describe("matchPublished", () => {
  it("pairs sites and trees by position", () => {
    const { sites, trees } = matchPublished(
      [site],
      [visit],
      [{ id: 1, ...size(90) }, { id: 2, ...size(90) }],
      [{ treeId: 11, ...size(90) }, { treeId: 12, ...size(90) }],
    );
    expect([...sites]).toEqual([[1, 100]]);
    expect([...trees]).toEqual([[1, 11], [2, 12]]);
  });

  it("gives no link where the draft has changed since", () => {
    const { sites, trees } = matchPublished(
      [{ ...site, name: "Renamed" }],
      [visit],
      [{ id: 1, ...size(91) }, { id: 2, ...size(80) }],
      [{ treeId: 11, ...size(90) }, { treeId: 12, ...size(80) }],
    );
    expect(sites.size).toBe(0);
    expect([...trees]).toEqual([[2, 12]]);
  });

  it("gives no links when trees were added or removed", () => {
    expect(matchPublished([site], [], [{ id: 1, ...size(90) }], []).trees.size).toBe(0);
  });
});
