/** What the score fields mean (D-046). Formulas: db/queries/metrics.sql.ts, calculateTDI2/3, TMD.Model Measurement.cs. */

export interface FieldHelpText {
  /** What the abbreviation stands for. */
  name?: string;
  text: string;
  /** Why there's no value, when there isn't one. */
  missing?: string;
}

/** RHI and RGI for a site or state. `speciesCount` is the total in the page's species table. */
export function ruckerHelp(
  kind: "height" | "girth",
  top: 5 | 10 | 20,
  value: number | null,
  speciesCount: number,
): FieldHelpText {
  const name = kind === "height" ? "Rucker Height Index" : "Rucker Girth Index";
  const text =
    kind === "height"
      ? `The average height of the ${top} tallest species here, using the tallest tree of each. A species without a height counts as zero.`
      : `The average girth of the ${top} largest species here, using the largest girth of each. A species without a girth counts as zero.`;
  if (value !== null) return { name, text };
  // The table counts botanical and common name pairs, the index only botanical names, so the table can reach `top` first.
  const missing =
    speciesCount < top
      ? `Missing here because only ${speciesCount} species ${speciesCount === 1 ? "is" : "are"} recorded.`
      : `Missing here because it needs at least ${top} species.`;
  return { name, text, missing };
}

export type TreeScore = "ENTSPTS2" | "ENTSPTS" | "TDI3" | "TDI2" | "Champion points" | "Champion points (abbreviated)";

const TREE_SCORES: Record<TreeScore, { name?: string; text: string; needsCrownSpread?: boolean }> = {
  ENTSPTS2: { text: "Height × girth² ÷ 100, in feet." },
  ENTSPTS: { text: "Height × girth, in feet." },
  TDI3: {
    name: "Tree Dimension Index",
    text: "Height, girth and crown spread, each as a share of the largest recorded for the species, added together. A tree holding all three records scores 3.",
    needsCrownSpread: true,
  },
  TDI2: {
    name: "Tree Dimension Index",
    text: "Height and girth, each as a share of the largest recorded for the species, added together. A tree holding both records scores 2.",
  },
  "Champion points": { text: "Girth in inches + height in feet + a quarter of the average crown spread in feet." },
  "Champion points (abbreviated)": {
    text: "Girth in inches + height in feet. Full champion points also add a quarter of the average crown spread, which wasn't measured.",
  },
};

export function treeScoreHelp(
  score: TreeScore,
  value: number | null,
  measured: { height: boolean; girth: boolean; crownSpread: boolean },
): FieldHelpText {
  const { name, text, needsCrownSpread = false } = TREE_SCORES[score];
  if (value !== null) return { name, text };
  const needs = [
    !measured.height && "height",
    !measured.girth && "girth",
    needsCrownSpread && !measured.crownSpread && "crown spread",
  ].filter((n) => n !== false);
  const missing =
    needs.length === 0
      ? "Missing here because there isn't enough data."
      : `Missing here because it needs a ${new Intl.ListFormat("en-GB").format(needs)}.`;
  return { name, text, missing };
}

/** Legacy `Imports/TreeBase.cs` and `Imports/Site.cs` `CalculateCoordinates`. */
export const CALCULATED_COORDINATES_HELP: Record<"tree" | "site", FieldHelpText> = {
  tree: {
    text: "No location was entered for this tree, so this is its site's location, or one worked out from other trees and sites on the same trip.",
  },
  site: {
    text: "No location was entered for this site, so this is worked out from its trees, or from other sites on the same trip.",
  },
};
