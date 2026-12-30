// Real 404 for a missing state id. The page's loading.tsx streams a
// skeleton before the page's own queries finish, which would turn a
// notFound() there into a 200; this layout renders before that boundary
// (see db/queries/exists.sql.ts).
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { stateExists } from "@/db/queries/exists.sql";
import { parseId } from "@/lib/request-params";

export default async function StateLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const stateId = parseId(id);
  if (stateId === null || !(await stateExists(stateId))) notFound();
  return children;
}
