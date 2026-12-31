// GET /api/import/county?lat=&lng= -> { county: string | null }. Used by the
// Sites step. Limited to people who can import, so it isn't an open proxy.
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { asAppSession } from "@/auth.config";
import { lookUpCounty } from "@/lib/county-lookup";

export async function GET(request: Request) {
  const session = asAppSession(await auth());
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!session.roles.includes("import")) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat") || NaN);
  const lng = Number(searchParams.get("lng") || NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    return NextResponse.json({ error: "invalid coordinates" }, { status: 400 });
  }

  try {
    return NextResponse.json({ county: await lookUpCounty(lat, lng) });
  } catch (error) {
    console.warn("County lookup failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "lookup failed" }, { status: 502 });
  }
}
