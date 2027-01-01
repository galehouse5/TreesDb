// Sites step -- task P3-04 (doc 05 §P3-04). Port of `ImportController.Sites`
// GET (`TMD/Controllers/ImportController.cs:84-97`) and its views
// (`Sites.cshtml`/`SitesPartial.cshtml`/`SitePartial.cshtml`): a list of the
// trip's sites, each either a read-only summary row or (by default, for any
// site currently failing Required-tag validation -- e.g. every freshly
// created blank site -- or when explicitly opened via "Edit") an inline
// edit form for `ImportSiteModel`'s exact field set
// (`TMD/Models/Import/ImportSiteModel.cs:9-36`): Name, Coordinates (+ the
// MapLibre picker), State, County, OwnershipType, OwnershipContactInfo (+
// "make public"), Comments, and (P3-08) the site's photo gallery below the
// form. Trees are edited on the Trees step -- see lib/import-sites.ts's
// header for why the Required-tag validation below excludes them.
//
// Design departure from legacy worth flagging (see actions.ts's header for
// the full reasoning): each site's own form saves ITSELF immediately on
// submit (closer to legacy's AJAX autosave path than to the non-JS
// full-page-POST fallback `SaveSites` implements) -- there is no single
// "submit the whole multi-site page" request in this port.
import { openState } from "@/lib/redisplay-state";
import type { Metadata } from "next";
import { canOpenTrip } from "../access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPinIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CoordinatePicker } from "@/components/import/coordinate-picker";
import { CountyLookup } from "@/components/import/county-lookup";
import { ConfirmSubmitButton } from "@/components/import/confirm-submit-button";
import { FormGuard } from "@/components/import/form-guard";
import { SubmitButton } from "@/components/import/submit-button";
import { NATIVE_SELECT_CLASS_NAME, SECTION_HEADER_CLASS, SECTION_TITLE_CLASS } from "@/components/import/wizard-ui";
import { PhotoGallery } from "@/components/import/photo-gallery";
import { cn } from "@/lib/utils";
import { listImportPhotosForTrip, type ImportPhoto } from "@/db/queries/import-photos.sql";
import {
  ensureSiteExists,
  getTrip,
  listImportSites,
  listStates,
  type ImportSite,
  type ImportStateOption,
} from "@/db/queries/import-drafts.sql";
import { stateBoundsText,
  buildSiteStep,
  siteToStepInput,
  type SiteStepFieldError,
  type SiteStepFieldName,
  type SiteStepInput,
} from "@/lib/import-sites";
import { COORDINATE_EXAMPLES } from "@/lib/units/parse-coordinates";
import { addSiteAction, continueSitesAction, removeSiteAction, saveSiteAction } from "./actions";
import { firstParam } from "@/lib/request-params";

export const metadata: Metadata = {
  title: "Import - Sites - TreesDb",
  description: "Enter each site where trees were measured on this trip.",
};

interface SitesStepPageProps {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function errorFor(errors: SiteStepFieldError[], field: SiteStepFieldName): string | undefined {
  return errors.find((e) => e.field === field)?.message;
}

interface RedisplayState {
  siteId: number;
  input: SiteStepInput;
  errors: SiteStepFieldError[];
  fromSaved?: boolean;
}

export default async function SitesStepPage({ params, searchParams }: SitesStepPageProps) {
  const { tripId: tripIdParam } = await params;
  // The layout shows the "Unauthorized" message.
  if (!(await canOpenTrip(tripIdParam))) return null;
  const tripId = Number(tripIdParam);
  const sp = await searchParams;

  // The layout (app/import/[tripId]/layout.tsx) already ran
  // assertTripEditable for this request.
  const trip = await getTrip(tripId);
  if (!trip) notFound();

  // `trip.InitializeSites(); Repositories.Imports.Save(trip);`
  // (`ImportController.cs:91-92`) -- runs on EVERY GET, unconditionally
  // stamping `last_saved` (see `ensureSiteExists`'s own header).
  await ensureSiteExists(tripId, { stateId: trip.defaultStateId, county: trip.defaultCounty }, new Date());

  const [sites, states, photos] = await Promise.all([
    listImportSites(tripId),
    listStates(),
    listImportPhotosForTrip(tripId),
  ]);
  const photosForSite = (siteId: number) => photos.filter((p) => p.importSiteId === siteId);

  const editParam = firstParam(sp.edit);
  const forcedEditId = editParam ? Number(editParam) : null;
  const showOptionalBanner = firstParam(sp.optional) === "1";

  // Sealed by the step's action (lib/redisplay-state.ts).
  const redisplay = openState<RedisplayState>(firstParam(sp.state));

  // One form open at a time, like the Trees step: the one asked for, else the
  // first site still failing Required-tag validation (legacy opens every
  // failing site, ImportMapping.cs:62-63, and posts them all together). The
  // page-level Add site/Continue buttons and other sites' Edit links submit
  // the open form with a compound intent, so typed fields always save first.
  const incompleteIds = new Set(
    sites.filter((site) => buildSiteStep(siteToStepInput(site)).errors.length > 0).map((site) => site.id),
  );
  const editingId =
    sites.find((site) => site.id === forcedEditId)?.id ?? sites.find((site) => incompleteIds.has(site.id))?.id ?? null;
  const openFormId = editingId !== null ? `site-form-${editingId}` : null;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden py-0 gap-0">
        <CardHeader className="bg-primary/5 py-4">
          <CardTitle as="h1" className="flex items-center gap-2 text-primary">
            <MapPinIcon className="size-4 text-primary/70" aria-hidden />
            Enter sites
          </CardTitle>
          <CardDescription>
            Add one entry for each distinct site (a stand of trees, a park, a single tree&apos;s location) measured
            on this trip.
          </CardDescription>
        </CardHeader>
      </Card>

      {sites.map((site) =>
        site.id === editingId ? (
          <SiteEditCard
            key={site.id}
            tripId={tripId}
            site={site}
            states={states}
            isRemovable={sites.length > 1}
            redisplay={redisplay && redisplay.siteId === site.id ? redisplay : null}
            photos={photosForSite(site.id)}
            opened={forcedEditId === site.id}
            errorKey={redisplay?.siteId === site.id ? firstParam(sp.state) : undefined}
          />
        ) : (
          <SiteSummaryCard
            key={site.id}
            tripId={tripId}
            site={site}
            states={states}
            photos={photosForSite(site.id)}
            incomplete={incompleteIds.has(site.id)}
          />
        ),
      )}

      {/* Full-width dashed "add" affordance so the control reads as part of
          the site list rather than a stray button on the page background
          (design-review finding). */}
      {openFormId ? (
        <Button
          type="submit"
          form={openFormId}
          name="intent"
          value="saveAndAddSite"
          variant="outline"
          className="w-full border-dashed"
        >
          Add site
        </Button>
      ) : (
        <form action={addSiteAction}>
          <input type="hidden" name="tripId" value={tripId} />
          <SubmitButton variant="outline" className="w-full border-dashed">
            Add site
          </SubmitButton>
        </form>
      )}

      {showOptionalBanner ? (
        <p
          role="alert"
          className="rounded-md border border-amber-500/40 bg-amber-50 p-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
        >
          One or more sites have coordinates that appear to fall outside their state&apos;s boundaries. Double check
          them, or continue anyway.
        </p>
      ) : null}

      <Card>
        <CardContent className="flex items-center justify-between gap-3">
          <Link href={`/import/${tripId}/trip`} className={cn(buttonVariants({ variant: "outline" }))}>
            Back
          </Link>
          <div className="flex items-center gap-3">
            {openFormId ? (
              <Button type="submit" form={openFormId} name="intent" value="saveAndContinue" size="lg">
                Continue
              </Button>
            ) : (
              <form action={continueSitesAction}>
                <input type="hidden" name="tripId" value={tripId} />
                <input type="hidden" name="ignoreOptionalErrors" value={showOptionalBanner ? "true" : "false"} />
                <SubmitButton
                  size="lg"
                  className={cn(showOptionalBanner && "bg-amber-600 text-white hover:bg-amber-600/90")}
                >
                  {showOptionalBanner ? "Continue, ignoring optional errors" : "Continue"}
                </SubmitButton>
              </form>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function stateLabel(state: ImportStateOption): string {
  return `${state.name} (${state.code})`;
}

function SiteSummaryCard({
  tripId,
  site,
  states,
  photos,
  incomplete,
}: {
  tripId: number;
  site: ImportSite;
  states: ImportStateOption[];
  photos: ImportPhoto[];
  incomplete: boolean;
}) {
  const state = states.find((s) => s.id === site.stateId);
  return (
    <Card className="border-l-4 border-l-primary/40">
      <CardContent className="flex items-center justify-between gap-4">
        <div>
          <p className="font-medium">{site.name || "(unnamed site)"}</p>
          <p className="text-sm text-muted-foreground">
            {[site.county, state?.name].filter(Boolean).join(", ")}
            {site.ownershipType ? ` · ${site.ownershipType}` : ""}
            {photos.length > 0 ? ` · ${photos.length} photo${photos.length === 1 ? "" : "s"}` : ""}
          </p>
          {incomplete ? <p className="text-sm text-destructive">Missing required details</p> : null}
        </div>
        <div className="flex shrink-0 gap-2">
          {/* Code-audit finding: standardized on the plain `<Link
              className={cn(buttonVariants(...))}>` idiom `trees/page.tsx`
              already uses for its own per-item "Edit" link, instead of this
              page's other idiom (`Button nativeButton={false} render={
              <Link/>}`) for the exact same affordance. */}
          <Link
            href={`/import/${tripId}/sites?edit=${site.id}`}
            data-save-intent={`saveAndEdit:${site.id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Edit
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function SiteEditCard({
  tripId,
  site,
  states,
  isRemovable,
  redisplay,
  photos,
  opened,
  errorKey,
}: {
  tripId: number;
  site: ImportSite;
  states: ImportStateOption[];
  isRemovable: boolean;
  redisplay: RedisplayState | null;
  photos: ImportPhoto[];
  /** See FormGuard. */
  opened: boolean;
  errorKey: string | undefined;
}) {
  const values: SiteStepInput = redisplay ? redisplay.input : siteToStepInput(site);
  const errors = redisplay ? redisplay.errors : [];
  const coordinatesInputId = `coordinates-${site.id}`;
  // `saveSiteAction` only ever redisplays Optional-tag errors (the
  // state-bounds warning) once the Required tier is already clean -- every
  // message in that case is Site.cs's `"(Optional) ..."`-prefixed text
  // (Site.cs:45). Detecting that here lets the retry submit flip
  // `ignoreOptionalErrors`, mirroring legacy's "Continue, ignoring optional
  // errors" button swap (`Sites.cshtml:47-49`, one level up the page; this
  // is the per-SITE equivalent `SaveSite` needs since `siteModel.
  // HasOptionalError` (`ImportController.cs:150`) is a per-site flag too).
  const hasOnlyOptionalErrors = errors.length > 0 && errors.every((e) => e.message.startsWith("(Optional)"));

  return (
    <Card>
      <CardHeader className={SECTION_HEADER_CLASS}>
        <CardTitle as="h2" className={cn("text-base", SECTION_TITLE_CLASS)}>{site.name || "New site"}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* The id lets page-level Add site/Continue join this form via the
            `form` attribute and save-then-act instead of discarding typed
            fields (UX audit 2026-07 P0). */}
        <form action={saveSiteAction} id={`site-form-${site.id}`} className="space-y-4">
          <FormGuard
            savedValues={JSON.stringify(values)}
            unsaved={redisplay !== null && !redisplay.fromSaved}
            opened={opened}
            errorKey={errorKey}
          />
          <input type="hidden" name="tripId" value={tripId} />
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="ignoreOptionalErrors" value={hasOnlyOptionalErrors ? "true" : "false"} />

          <div className="space-y-1">
            <label htmlFor={`name-${site.id}`} className="text-sm font-medium">
              Site name
            </label>
            <Input
              id={`name-${site.id}`}
              name="name"
              defaultValue={values.name}
              aria-invalid={!!errorFor(errors, "name")}
              aria-describedby={errorFor(errors, "name") ? "name-error" : undefined}
            />
            {errorFor(errors, "name") ? (
              <p id="name-error" role="alert" className="text-xs text-destructive">
                {errorFor(errors, "name")}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor={coordinatesInputId} className="text-sm font-medium">
              Coordinates
            </label>
            <p className="text-xs text-muted-foreground">
              Optional - calculated from tree locations if left blank. E.g. {COORDINATE_EXAMPLES}. A Google Maps link works too.
            </p>
            <div className="flex gap-2">
              <Input
                id={coordinatesInputId}
                name="coordinates"
                defaultValue={values.coordinates}
                aria-invalid={!!errorFor(errors, "coordinates")}
                aria-describedby={errorFor(errors, "coordinates") ? "coordinates-error" : undefined}
              />
              <CoordinatePicker
                targetInputId={coordinatesInputId}
                boundsSelectId={`stateId-${site.id}`}
                countyInputId={`county-${site.id}`}
              />
            </div>
            {errors
              .filter((e) => e.field === "coordinates")
              .map((e, i) => (
                <p key={i} id={i === 0 ? "coordinates-error" : undefined} role="alert" className="text-xs text-destructive">
                  {e.message}
                </p>
              ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor={`stateId-${site.id}`} className="text-sm font-medium">
                State
              </label>
              <select
                id={`stateId-${site.id}`}
                name="stateId"
                defaultValue={values.stateId ?? ""}
                aria-invalid={!!errorFor(errors, "stateId")}
                aria-describedby={errorFor(errors, "stateId") ? "stateId-error" : undefined}
                className={NATIVE_SELECT_CLASS_NAME}
              >
                <option value="">None selected</option>
                {states.map((s) => (
                  <option key={s.id} value={s.id} data-bounds={stateBoundsText(s)}>
                    {stateLabel(s)}
                  </option>
                ))}
              </select>
              {errorFor(errors, "stateId") ? (
                <p id="stateId-error" role="alert" className="text-xs text-destructive">
                  {errorFor(errors, "stateId")}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label htmlFor={`county-${site.id}`} className="text-sm font-medium">
                County
              </label>
              <Input
                id={`county-${site.id}`}
                name="county"
                defaultValue={values.county}
                aria-invalid={!!errorFor(errors, "county")}
                aria-describedby={errorFor(errors, "county") ? "county-error" : undefined}
              />
              <CountyLookup
                coordinatesInputId={coordinatesInputId}
                countyInputId={`county-${site.id}`}
                savedCoordinates={values.coordinates}
                savedCounty={values.county}
              />
              {errorFor(errors, "county") ? (
                <p id="county-error" role="alert" className="text-xs text-destructive">
                  {errorFor(errors, "county")}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={`ownershipType-${site.id}`} className="text-sm font-medium">
              Ownership type
            </label>
            <Input
              id={`ownershipType-${site.id}`}
              name="ownershipType"
              defaultValue={values.ownershipType}
              aria-invalid={!!errorFor(errors, "ownershipType")}
              aria-describedby={errorFor(errors, "ownershipType") ? "ownershipType-error" : undefined}
            />
            {errorFor(errors, "ownershipType") ? (
              <p id="ownershipType-error" role="alert" className="text-xs text-destructive">
                {errorFor(errors, "ownershipType")}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor={`ownershipContactInfo-${site.id}`} className="text-sm font-medium">
              Ownership contact
            </label>
            <Textarea
              id={`ownershipContactInfo-${site.id}`}
              name="ownershipContactInfo"
              defaultValue={values.ownershipContactInfo}
              aria-invalid={!!errorFor(errors, "ownershipContactInfo")}
              aria-describedby={errorFor(errors, "ownershipContactInfo") ? "ownershipContactInfo-error" : undefined}
              rows={2}
            />
            {errorFor(errors, "ownershipContactInfo") ? (
              <p id="ownershipContactInfo-error" role="alert" className="text-xs text-destructive">
                {errorFor(errors, "ownershipContactInfo")}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <input
              id={`makeOwnershipContactInfoPublic-${site.id}`}
              name="makeOwnershipContactInfoPublic"
              type="checkbox"
              defaultChecked={values.makeOwnershipContactInfoPublic}
              className="size-4 rounded border-input accent-primary"
            />
            <label htmlFor={`makeOwnershipContactInfoPublic-${site.id}`} className="text-sm font-medium">
              Make contact public
            </label>
          </div>

          <div className="space-y-1">
            <label htmlFor={`comments-${site.id}`} className="text-sm font-medium">
              Comments
            </label>
            <Textarea
              id={`comments-${site.id}`}
              name="comments"
              defaultValue={values.comments}
              aria-invalid={!!errorFor(errors, "comments")}
              aria-describedby={errorFor(errors, "comments") ? "comments-error" : undefined}
              rows={3}
            />
            {errorFor(errors, "comments") ? (
              <p id="comments-error" role="alert" className="text-xs text-destructive">
                {errorFor(errors, "comments")}
              </p>
            ) : null}
          </div>

          <div className="flex justify-between gap-2">
            <SubmitButton
              className={cn(hasOnlyOptionalErrors && "bg-amber-600 text-white hover:bg-amber-600/90")}
            >
              {hasOnlyOptionalErrors ? "Save anyway" : "Save site"}
            </SubmitButton>
            {isRemovable ? (
              <ConfirmSubmitButton
                formAction={removeSiteAction}
                variant="destructive"
                message="Remove this site and its trees?"
              >
                Remove
              </ConfirmSubmitButton>
            ) : null}
          </div>
        </form>
        <div className="mt-4">
          <PhotoGallery
            tripId={tripId}
            ownerKind="site"
            ownerId={site.id}
            photos={photos}
            returnTo={`/import/${tripId}/sites?edit=${site.id}`}
          />
        </div>
      </CardContent>
    </Card>
  );
}
