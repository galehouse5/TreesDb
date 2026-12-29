import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { asAppSession } from "@/auth.config";
import { TripAccessError, assertTripEditable } from "@/db/queries/import-drafts.sql";
import { parseId } from "@/lib/request-params";

/**
 * Whether the signed-in user may open this trip. Redirects to login when
 * signed out; 404s for a bad or missing trip.
 *
 * Every page under `[tripId]` must call this before reading any trip data.
 * The layout's check alone isn't enough: Next.js renders a layout and its
 * page independently, so a page's output is sent to the browser even when
 * the layout doesn't show it.
 */
export const canOpenTrip = cache(async (tripIdParam: string): Promise<boolean> => {
  const tripId = parseId(tripIdParam);
  if (tripId === null) notFound();

  const session = asAppSession(await auth());
  if (!session) {
    redirect(`/account/login?callbackUrl=${encodeURIComponent(`/import/${tripIdParam}/trip`)}`);
  }

  try {
    await assertTripEditable(tripId, session.userId, session.roles);
    return true;
  } catch (err) {
    if (!(err instanceof TripAccessError)) throw err;
    if (err.reason === "not-found") notFound();
    return false;
  }
});
