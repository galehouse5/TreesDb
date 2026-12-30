// Trees step -- task P3-05 (doc 05 §P3-05). Port of `ImportController.Trees`
// GET (`ImportController.cs:222-234`) and its view (`TMD/Views/Import/Trees.cshtml`
// + `EditorTemplates/ImportSiteTreesModel.cshtml` + `DisplayTemplates/ImportTreeModel.cshtml`):
// ALL of the trip's sites render on this one page (no separate site-nav --
// `Trees.cshtml:31-34`'s `for (site in Model.Sites)` loop), each showing its
// own nested list of trees with per-site "Add tree".
//
// See lib/import-trees.ts's header for the field-set/single-vs-multi-trunk
// finding this page's design follows (it exposes the fuller domain-model
// field set -- Status/AgeClass/AgeType/TerrainType/FormType/trunks -- per
// this task's explicit brief, not the trimmed legacy HTML).
import { openState } from "@/lib/redisplay-state";
import type { Metadata } from "next";
import { canOpenTrip } from "../access";
import Link from "next/link";
import { TreePineIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/import/confirm-submit-button";
import { SubmitButton } from "@/components/import/submit-button";
import { SECTION_HEADER_CLASS, SECTION_TITLE_CLASS } from "@/components/import/wizard-ui";
import { PhotoGallery } from "@/components/import/photo-gallery";
import { cn } from "@/lib/utils";
import { listImportPhotosForTrip } from "@/db/queries/import-photos.sql";
import { listImportSites, listStates } from "@/db/queries/import-drafts.sql";
import { stateBoundsText } from "@/lib/import-sites";
import {
  initializeTreesForTrip,
  listAllSiteTreesForTrip,
  listTrunksByTree,
  type TreeRecord,
  type TrunkRecord,
} from "@/db/queries/import-trees.sql";
import { ImportTreeType, buildTreeStep, distanceToEditableText } from "@/lib/import-trees";
import { treeRecordToStepInput } from "@/lib/import-finish";
import { CoordinatesFormat } from "@/lib/units/parse-coordinates";
import type { TreeRedisplayState } from "./actions";
import { TreeForm } from "./tree-form";
import { addTreeAction, continueAction, removeTreeAction } from "./actions";
import { firstParam } from "@/lib/request-params";

export const metadata: Metadata = {
  title: "Import - Trees - TreesDb",
  description: "Add the trees measured at each site on this trip.",
};

interface TreesStepPageProps {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function treeSummaryLabel(tree: TreeRecord): string {
  return tree.scientificName.trim() !== "" ? tree.scientificName : "(Unidentified)";
}

/** Parent site's stored coordinates, when both axes are specified -- seeds
 * each tree's coordinate-picker viewport (legacy CoordinatePicker.js tier 2)
 * instead of a continental-US default. */
function siteViewFor(site: { latitude: number; latitudeInputFormat: number; longitude: number; longitudeInputFormat: number }): { lat: number; lng: number } | null {
  const specified = (f: number) =>
    f !== CoordinatesFormat.Invalid && f !== CoordinatesFormat.Unspecified;
  if (!specified(site.latitudeInputFormat) || !specified(site.longitudeInputFormat)) return null;
  return { lat: site.latitude, lng: site.longitude };
}

function firstTreeNeedingRequiredFields(
  sites: { id: number }[],
  treesBySite: Record<number, TreeRecord[]>,
): number | null {
  for (const site of sites) {
    for (const tree of treesBySite[site.id] ?? []) {
      // trunksCount only feeds normalization, never Required checks.
      if (buildTreeStep(treeRecordToStepInput(tree), 0).requiredErrors.length > 0) return tree.id;
    }
  }
  return null;
}

export default async function TreesStepPage({ params, searchParams }: TreesStepPageProps) {
  const { tripId: tripIdParam } = await params;
  // The layout shows the "Unauthorized" message.
  if (!(await canOpenTrip(tripIdParam))) return null;
  const tripId = Number(tripIdParam);
  const sp = await searchParams;

  // Auth/ownership is layout.tsx's job (it runs assertTripEditable and
  // renders the unauthorized notice) -- the duplicate page-level re-check
  // that used to live here mapped the same condition to notFound(),
  // diverging from every sibling step page (code-audit finding).

  // `Trip.InitializeTrees` + `Uow.Persist()` -- unconditional on every GET
  // (ImportController.cs:229-230).
  await initializeTreesForTrip(tripId, new Date());

  const sites = await listImportSites(tripId);
  const states = await listStates();
  const treesBySite = await listAllSiteTreesForTrip(tripId);
  const photos = await listImportPhotosForTrip(tripId);
  const photosForTree = (treeId: number) => photos.filter((p) => p.importTreeId === treeId);

  const editIdRaw = firstParam(sp.edit);
  // Legacy opened every tree failing Required validation, so a fresh trip's
  // blank tree showed its form at once (ImportMapping.cs:85-86). This page
  // edits one tree at a time, so with no explicit `?edit=` it opens the
  // first such tree in site order instead of a collapsed "(Unidentified)"
  // summary behind an Edit link.
  const editId = editIdRaw ? Number(editIdRaw) : firstTreeNeedingRequiredFields(sites, treesBySite);
  // When a tree form is open, page-level Add tree/Continue submit THAT form
  // (via the `form` attribute) with a compound intent, so its typed fields
  // save instead of being discarded (UX audit 2026-07 P0). Only an editId
  // that resolves to a real tree renders a form to join.
  const openFormId =
    editId !== null && Object.values(treesBySite).some((list) => list.some((t) => t.id === editId))
      ? `tree-form-${editId}`
      : null;

  // Sealed by the step's action (lib/redisplay-state.ts).
  const redisplay = openState<TreeRedisplayState>(firstParam(sp.state));

  let editingTrunks: TrunkRecord[] = [];
  if (editId) {
    for (const trees of Object.values(treesBySite)) {
      if (trees.some((t) => t.id === editId)) {
        editingTrunks = await listTrunksByTree(editId);
        break;
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Enter presses a form's first submit button in page order, and other
          trees' Remove buttons join this form from above it. This one comes
          first, so Enter is a plain save. */}
      {openFormId ? <button type="submit" form={openFormId} hidden tabIndex={-1} aria-hidden="true" /> : null}
      <Card className="overflow-hidden py-0 gap-0">
        <CardHeader className="bg-primary/5 py-4">
          <CardTitle as="h1" className="flex items-center gap-2 text-primary">
            <TreePineIcon className="size-4 text-primary/70" aria-hidden />
            Enter trees
          </CardTitle>
          <CardDescription>Add every tree measured at each site, single- or multi-trunk.</CardDescription>
        </CardHeader>
      </Card>

      {sites.map((site) => {
        const trees = treesBySite[site.id] ?? [];
        const siteView = siteViewFor(site);
        const siteState = states.find((s) => s.id === site.stateId);
        return (
          <Card key={site.id}>
            <CardHeader className={SECTION_HEADER_CLASS}>
              <CardTitle as="h2" className={SECTION_TITLE_CLASS}>{site.name || "(unnamed site)"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {trees.map((tree) =>
                tree.id === editId ? (
                  <TreeForm
                    key={tree.id}
                    tripId={tripId}
                    tree={tree}
                    trunks={editingTrunks}
                    redisplay={redisplay}
                    isRemovable={trees.length > 1}
                    opened={editIdRaw !== undefined}
                    errorKey={redisplay ? firstParam(sp.state) : undefined}
                    siteView={siteView}
                    stateBounds={siteState ? stateBoundsText(siteState) : undefined}
                  >
                    <PhotoGallery
                      tripId={tripId}
                      ownerKind="tree"
                      ownerId={tree.id}
                      photos={photosForTree(tree.id)}
                      returnTo={`/import/${tripId}/trees?edit=${tree.id}`}
                    />
                  </TreeForm>
                ) : (
                  <div key={tree.id} className="rounded-lg border bg-card p-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{treeSummaryLabel(tree)}</h3>
                      <Link
                        href={`/import/${tripId}/trees?edit=${tree.id}`}
                        data-save-intent={`saveAndEdit:${tree.id}`}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                      >
                        Edit
                      </Link>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <li>{tree.commonName || "(no common name)"}</li>
                      {tree.heightInputFormat !== 1 ? <li>Height: {distanceToEditableText(tree.height, tree.heightInputFormat)}</li> : null}
                      {tree.girthInputFormat !== 1 ? (
                        <li>{tree.type === ImportTreeType.MultiTrunk ? "Combined girth" : "Girth"}: {distanceToEditableText(tree.girth, tree.girthInputFormat)}</li>
                      ) : null}
                      {tree.crownSpreadInputFormat !== 1 ? (
                        <li>Crown spread: {distanceToEditableText(tree.crownSpread, tree.crownSpreadInputFormat)}</li>
                      ) : null}
                      {photosForTree(tree.id).length > 0 ? (
                        <li>
                          {photosForTree(tree.id).length} photo{photosForTree(tree.id).length === 1 ? "" : "s"}
                        </li>
                      ) : null}
                    </ul>
                    {trees.length > 1 && openFormId ? (
                      <ConfirmSubmitButton
                        form={openFormId}
                        name="intent"
                        value={`removeTree:${tree.id}`}
                        variant="destructive"
                        size="sm"
                        className="mt-2"
                        message="Remove this tree?"
                      >
                        Remove
                      </ConfirmSubmitButton>
                    ) : trees.length > 1 ? (
                      <form action={removeTreeAction} className="mt-2">
                        <input type="hidden" name="tripId" value={tripId} />
                        <input type="hidden" name="treeId" value={tree.id} />
                        <ConfirmSubmitButton variant="destructive" size="sm" message="Remove this tree?">
                          Remove
                        </ConfirmSubmitButton>
                      </form>
                    ) : null}
                  </div>
                ),
              )}

              {/* Full-width dashed "add" affordance -- same design-review
                  treatment `sites/page.tsx`'s "Add site" already uses, so
                  the two per-list "add" controls (site list here, but the
                  card also NESTS a per-site tree list) read consistently
                  instead of one being a small plain button (code-audit
                  finding). */}
              {openFormId ? (
                <Button
                  type="submit"
                  form={openFormId}
                  name="intent"
                  value={`saveAndAddTree:${site.id}`}
                  variant="outline"
                  className="w-full border-dashed"
                >
                  Add tree
                </Button>
              ) : (
                <form action={addTreeAction}>
                  <input type="hidden" name="tripId" value={tripId} />
                  <input type="hidden" name="siteId" value={site.id} />
                  <SubmitButton variant="outline" className="w-full border-dashed">
                    Add tree
                  </SubmitButton>
                </form>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardContent className="flex items-center justify-between">
          <Link href={`/import/${tripId}/sites`} className={cn(buttonVariants({ variant: "outline" }))}>
            Back
          </Link>
          {openFormId ? (
            <Button type="submit" form={openFormId} name="intent" value="saveAndContinue" size="lg">
              Continue
            </Button>
          ) : (
            <form action={continueAction}>
              <input type="hidden" name="tripId" value={tripId} />
              <SubmitButton size="lg">Continue</SubmitButton>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
