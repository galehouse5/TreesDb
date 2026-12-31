"use client";

// Fills in a blank county from the site's coordinates, whether typed or picked
// on the map (D-039). It never replaces a county someone typed; one it filled in
// itself follows the coordinates when they change. If the lookup fails or the
// site is outside the US, the field just stays blank.
import { useEffect, useRef, useState } from "react";
import { parseBothAxes, writeInputValue } from "./coordinate-picker";

/** Long enough that typing coordinates doesn't send a lookup per keystroke. */
const TYPING_PAUSE_MS = 600;

interface CountyLookupProps {
  coordinatesInputId: string;
  countyInputId: string;
  /** The values the form was rendered with. A change means it was re-rendered by a save. */
  savedCoordinates: string;
  savedCounty: string;
}

export function CountyLookup({ coordinatesInputId, countyInputId, savedCoordinates, savedCounty }: CountyLookupProps) {
  const [status, setStatus] = useState<"idle" | "looking" | "filled">("idle");
  const filledRef = useRef<string | null>(null);

  useEffect(() => {
    const coordinates = document.getElementById(coordinatesInputId);
    const county = document.getElementById(countyInputId);
    if (!(coordinates instanceof HTMLInputElement) || !(county instanceof HTMLInputElement)) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    const isOurs = () => county.value.trim() === "" || county.value === filledRef.current;

    const lookUp = async () => {
      const point = parseBothAxes(coordinates.value);
      if (!point || !isOurs()) return;
      const current = (request = new AbortController());
      setStatus("looking");
      let found: string | null = null;
      try {
        const response = await fetch(`/api/import/county?lat=${point.lat}&lng=${point.lng}`, { signal: current.signal });
        if (response.ok) found = ((await response.json()) as { county: string | null }).county;
      } catch {
        // Offline or replaced by a newer lookup: the field can still be typed in.
      }
      if (current.signal.aborted) return;
      if (!isOurs()) return setStatus("idle");
      // Also clears our own earlier answer when the new point has no county.
      if (county.value !== (found ?? "")) {
        filledRef.current = found;
        writeInputValue(county, found ?? "");
      }
      setStatus(found ? "filled" : "idle");
    };

    const onCoordinates = () => {
      clearTimeout(timer);
      request?.abort();
      setStatus("idle");
      timer = setTimeout(lookUp, TYPING_PAUSE_MS);
    };
    const onCounty = () => {
      if (county.value !== filledRef.current) setStatus("idle");
    };

    coordinates.addEventListener("input", onCoordinates);
    county.addEventListener("input", onCounty);
    // Coordinates already there with no county: saved before the lookup finished.
    if (county.value.trim() === "") timer = setTimeout(lookUp, 0);
    return () => {
      clearTimeout(timer);
      request?.abort();
      coordinates.removeEventListener("input", onCoordinates);
      county.removeEventListener("input", onCounty);
    };
  }, [coordinatesInputId, countyInputId, savedCoordinates, savedCounty]);

  return (
    <p role="status" className="text-xs text-muted-foreground empty:hidden">
      {status === "looking" ? "Looking up the county..." : null}
      {status === "filled" ? "Filled in from the coordinates. Change it if it's wrong." : null}
    </p>
  );
}
