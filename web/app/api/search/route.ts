/**
 * Search suggestions as JSON, for the header search box. Also answers
 * `/search` requests sent with `X-Requested-With: XMLHttpRequest`, the
 * address legacy used (rewritten here by next.config.ts).
 *
 * At most 5 results per category, followed by a "message" row when there
 * are none or more. Field casing is legacy's.
 */
import { NextResponse, type NextRequest } from "next/server";
import { cleanSearchTerm, composeSearch, type SearchResultModel } from "@/app/search/compose";

const MAX_RESULTS_PER_CATEGORY = 5;

export async function GET(request: NextRequest) {
  const { term, results, hasAllResults } = await composeSearch(
    cleanSearchTerm(request.nextUrl.searchParams.get("term")),
    MAX_RESULTS_PER_CATEGORY,
  );
  const message = (description: string): SearchResultModel => ({
    category: "message",
    subject: "",
    description,
    url: `/search?term=${encodeURIComponent(term)}`,
  });
  const rows =
    results.length === 0
      ? [message("No results found")]
      : hasAllResults
        ? results
        : [...results, message("Show more results")];
  return NextResponse.json(
    rows.map((r) => ({ Category: r.category, Subject: r.subject, Description: r.description, Url: r.url })),
  );
}
