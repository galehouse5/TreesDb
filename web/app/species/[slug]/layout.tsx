// Real 404 for an unknown species slug. The page's loading.tsx streams a
// skeleton before the page's queries finish, which would turn a notFound()
// there into a 200; this layout renders before that boundary (see
// db/queries/exists.sql.ts). The resolution is cached per request, so the
// page reuses it.
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { renamedSpeciesSlug } from "@/db/queries/species-state-details.sql";
import { resolveSpeciesSlugCached } from "./resolve";

export default async function SpeciesLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await resolveSpeciesSlugCached(slug))) {
    // Old links to a renamed species. A layout can't read `?site=` or `?state=`,
    // so those open the whole species page.
    const renamed = await renamedSpeciesSlug(slug);
    if (renamed) permanentRedirect(`/species/${renamed}`);
    notFound();
  }
  return children;
}
