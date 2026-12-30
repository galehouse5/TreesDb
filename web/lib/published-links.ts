// Matches a finished trip's draft sites and trees to the public pages they were
// published to.
//
// The import writes one visit per site and one measurement per tree, in draft
// order, and doesn't record which came from which. So the two lists are paired
// by position, and only where the values still agree: a draft revised since it
// was finished gets no link rather than a wrong one.

export interface DraftSite {
  id: number;
  name: string;
  stateId: number | null;
}
export interface DraftTree {
  id: number;
  height: number;
  girth: number;
  crownSpread: number;
}
export interface PublishedVisit {
  siteId: number;
  name: string;
  stateId: number;
}
export interface PublishedMeasurement {
  treeId: number;
  height: number;
  girth: number;
  crownSpread: number;
}

/** Draft id to public id. `sites` and `trees` in id order, trees grouped by site. */
export function matchPublished(
  sites: readonly DraftSite[],
  visits: readonly PublishedVisit[],
  trees: readonly DraftTree[],
  measurements: readonly PublishedMeasurement[],
): { sites: Map<number, number>; trees: Map<number, number> } {
  const matched = { sites: new Map<number, number>(), trees: new Map<number, number>() };
  if (sites.length === visits.length) {
    sites.forEach((site, i) => {
      const visit = visits[i];
      if (site.stateId === visit.stateId && site.name.toLowerCase() === visit.name.toLowerCase()) {
        matched.sites.set(site.id, visit.siteId);
      }
    });
  }
  if (trees.length === measurements.length) {
    trees.forEach((tree, i) => {
      const m = measurements[i];
      if (tree.height === m.height && tree.girth === m.girth && tree.crownSpread === m.crownSpread) {
        matched.trees.set(tree.id, m.treeId);
      }
    });
  }
  return matched;
}
