// Opens a draft where it needs attention: the first step with something
// missing, or Review when nothing is. Used by the import list's Continue.
import { notFound, redirect } from "next/navigation";
import { validateTripForFinish } from "@/lib/import-finish";
import { canOpenTrip } from "./access";
import { loadReviewGraph, toFinishGraphInput } from "./review/load-graph";

export default async function ImportTripPage({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  if (!(await canOpenTrip(tripId))) return null;
  const graph = await loadReviewGraph(Number(tripId));
  if (!graph) notFound();

  const levels = new Set(validateTripForFinish(toFinishGraphInput(graph)).requiredErrors.map((e) => e.level));
  const step = levels.has("trip")
    ? "trip"
    : levels.has("trip-sites") || levels.has("site")
      ? "sites"
      : levels.size > 0
        ? "trees"
        : "review";
  redirect(`/import/${tripId}/${step}`);
}
