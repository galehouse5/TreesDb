# Checks before the switch, 2027-01-02

Run on a local production build, with the copy of the new database made on
2026-12-29, against the pages saved from the legacy site in July 2026.

## Comparison with the legacy site

| Category | Checks | Pass | Accepted before | To review |
|---|---|---|---|---|
| redirects | 6 | 6 | 0 | 0 |
| markers | 8,838 | 8,838 | 0 | 0 |
| markerinfo | 20,789 | 20,789 | 0 | 0 |
| autocomplete | 47 | 47 | 0 | 0 |
| search | 238 | 120 | 116 | 2 |
| exports | 2,540 | 2,066 | 473 | 1 |
| pages | 380,125 | 376,378 | 106 | 3,641 |
| derived scores | 25,729 | 25,665 | 64 | 0 |

Every difference in the last column was sorted by cause. None is unexplained.

| Differences | Cause |
|---|---|
| 3,473 pages, less the 8 ties below | On a species page, a state or site link opens the species within it (D-034) |
| 132 pages | The state page's Sites grid follows the visitor's units; legacy always showed feet (D-034) |
| 16 pages | An empty grid says "Nothing to show here." |
| 12 pages, 1 export | Vitis labrusca: legacy split its name in the wrong place, and its links and export didn't work (D-033) |
| 12 pages | Two trees tie for a record and the new site picks the lowest id (W-001), including the 8 above |
| 4 pages | Species counts after the spelling clean-up (D-016); seen in July too |
| 2 searches | Spaces around a search are ignored; legacy's results changed with them |

They still count as failures in the reports: new waivers need the repo owner's
approval. The checker now joins pages that React sends in pieces
(`verify/join-streamed-html.ts`). Without that it reported 21,910 failures.

Not covered: trips added to the legacy site since July, and the legacy tables
themselves. Both need a fresh dump (P4-02).

## Other checks

- Backup and restore: a dump of the local copy restored into an empty database
  was identical in every table, sequence, index and constraint.
- Browsers: the whole `e2e/` suite passes in Chromium, Firefox and WebKit as an
  iPhone 14. These are test builds of the engines, not real devices. Firefox's
  has no WebGL, so its map showed the fallback message.
- Accessibility (axe-core, WCAG 2.2 AA and best practice): public pages in all
  three engines, signed-in pages in Chromium and WebKit. Low-contrast red text,
  an error list and some heading levels were fixed. What's left is one false
  alarm: the logo's "T" is drawn as the tree.
- Packages: no known advisories reach visitors. `glob` (through Sentry's build
  plugin) and some development-only tools still have some.
