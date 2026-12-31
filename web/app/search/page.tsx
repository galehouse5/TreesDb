/**
 * Search results. The `search-*` class names and `data-category` are read by
 * parity/extractors/new/search-results.ts.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { firstParam } from "@/lib/request-params";
import { cleanSearchTerm, composeSearch } from "./compose";

const MAX_RESULTS_PER_CATEGORY = 25;

export const metadata: Metadata = {
  title: "Search - TreesDb",
  robots: { index: false },
};

const CATEGORY_ACCENT: Record<string, string> = {
  states: "border-l-badge",
  sites: "border-l-primary",
  species: "border-l-link",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { term: rawTerm } = await searchParams;
  const { term, results, hasAllResults } = await composeSearch(
    cleanSearchTerm(firstParam(rawTerm) ?? null),
    MAX_RESULTS_PER_CATEGORY,
  );
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 p-4">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border bg-secondary px-4 py-2.5">
          <h1 className="search-heading font-semibold text-secondary-foreground">Search results for &quot;{term}&quot;</h1>
        </div>
        {results.length === 0 ? (
          <div className="space-y-3 p-4 text-sm">
            <p className="search-no-results font-medium">No results found.</p>
            <p className="text-muted-foreground">
              Search matches part of a site, state or species name, as it&apos;s spelled in the database. Try fewer or
              shorter words, or look through the full lists of{" "}
              <Link href="/locations" className="text-link underline underline-offset-2">
                locations
              </Link>{" "}
              and{" "}
              <Link href="/species" className="text-link underline underline-offset-2">
                species
              </Link>
              , which can be filtered by county.
            </p>
          </div>
        ) : (
          <ul className="search-results divide-y divide-border">
            {results.map((r) => (
              <li
                key={`${r.category}-${r.url}`}
                data-category={r.category}
                className={cn(
                  "search-result flex flex-wrap items-center justify-between gap-x-4 border-l-[3px] px-4 py-2 text-sm",
                  CATEGORY_ACCENT[r.category],
                )}
              >
                <Link
                  href={r.url}
                  prefetch={false}
                  className={cn("py-1 font-medium text-link hover:underline", r.category === "species" && "italic")}
                >
                  {r.subject}
                </Link>
                <span className="search-result-description py-1 text-muted-foreground">{r.description}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!hasAllResults && (
        <p className="mt-3 text-sm text-muted-foreground">
          Only the first {MAX_RESULTS_PER_CATEGORY} of each kind are shown. Add more of the name to narrow it down.
        </p>
      )}
    </div>
  );
}
