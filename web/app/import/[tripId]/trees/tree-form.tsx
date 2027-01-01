// Tree edit form + trunk sub-forms -- task P3-05 (doc 05 §P3-05). Renders
// the fuller domain-model field set (see lib/import-trees.ts's header for
// why this goes beyond the trimmed legacy `ImportTreeModel`/
// `ImportTreeModel.cshtml`): CommonName/ScientificName, Status/AgeClass/
// AgeType/Age, Height(+method)/Girth/CrownSpread/Elevation, Terrain type,
// Coordinates, General comments, plus, for trees already saved as multi-trunk (D-043), a tree-type toggle and (multi-trunk
// only) Form type, Combined girth number of trunks, and a trunk sub-form
// list with add/remove.
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CoordinatePicker } from "@/components/import/coordinate-picker";
import { NATIVE_SELECT_CLASS_NAME } from "@/components/import/wizard-ui";
import { cn } from "@/lib/utils";
import type { TreeRecord, TrunkRecord } from "@/db/queries/import-trees.sql";
import {
  AGE_CLASS_OPTIONS,
  AGE_TYPE_OPTIONS,
  HEIGHT_MEASUREMENT_METHOD_OPTIONS,
  ImportTreeType,
  MULTI_TRUNK_FORM_OPTIONS,
  STATUS_OPTIONS,
  TERRAIN_OPTIONS,
  coordinatesToEditableText,
  distanceToEditableText,
  elevationToEditableText,
  type TreeFieldError,
  type TreeStepInput,
  type TrunkFieldError,
  type TrunkInput,
} from "@/lib/import-trees";
import { COORDINATE_EXAMPLES } from "@/lib/units/parse-coordinates";
import type { TreeRedisplayState } from "./actions";
import { ConfirmSubmitButton } from "@/components/import/confirm-submit-button";
import { FormGuard } from "@/components/import/form-guard";
import { SpeciesFields } from "@/components/import/species-fields";
import { removeTreeAction, saveTreeAction } from "./actions";

// Code-audit finding: this used to be a local literal duplicating
// `app/import/[tripId]/sites/page.tsx`'s state-select class string --
// hoisted to the shared `NATIVE_SELECT_CLASS_NAME` constant
// (components/import/wizard-ui.tsx) instead.
const selectClassName = NATIVE_SELECT_CLASS_NAME;

function fieldError(errors: TreeFieldError[] | undefined, field: TreeFieldError["field"]): string | undefined {
  return errors?.find((e) => e.field === field)?.message;
}

function trunkFieldError(
  errors: TrunkFieldError[] | undefined,
  field: TrunkFieldError["field"],
): string | undefined {
  return errors?.find((e) => e.field === field)?.message;
}

function ErrorText({ id, message }: { id?: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

function defaultInputFor(tree: TreeRecord): TreeStepInput {
  return {
    treeType: tree.type,
    commonName: tree.commonName,
    scientificName: tree.scientificName,
    status: tree.status,
    ageClass: tree.ageClass,
    ageType: tree.ageType,
    age: tree.age === null ? "" : String(tree.age),
    height: distanceToEditableText(tree.height, tree.heightInputFormat),
    heightMeasurementMethod: tree.heightMeasurementMethod,
    girth: distanceToEditableText(tree.girth, tree.girthInputFormat),
    combinedGirthNumberOfTrunks: tree.combinedGirthNumberOfTrunks === null ? "" : String(tree.combinedGirthNumberOfTrunks),
    crownSpread: distanceToEditableText(tree.crownSpread, tree.crownSpreadInputFormat),
    elevation: elevationToEditableText(tree.elevation, tree.elevationInputFormat),
    terrainType: tree.terrainType,
    formType: tree.formType,
    coordinates: coordinatesToEditableText(
      tree.latitude,
      tree.latitudeInputFormat,
      tree.longitude,
      tree.longitudeInputFormat,
    ),
    generalComments: tree.generalComments,
  };
}

function defaultTrunkInputFor(trunk: TrunkRecord): TrunkInput {
  return {
    girth: distanceToEditableText(trunk.girth, trunk.girthInputFormat),
    girthMeasurementHeight: distanceToEditableText(trunk.girthMeasurementHeight, trunk.girthMeasurementHeightInputFormat),
    height: distanceToEditableText(trunk.height, trunk.heightInputFormat),
    trunkComments: trunk.trunkComments,
  };
}

interface TreeFormProps {
  tripId: number;
  tree: TreeRecord;
  trunks: TrunkRecord[];
  redisplay: TreeRedisplayState | null;
  /** The site has other trees, so this one can go (legacy: only when more than one). */
  isRemovable: boolean;
  /** See FormGuard. */
  opened: boolean;
  errorKey: string | undefined;
  /** Parent site's parsed coordinates, if it has any -- seeds the picker's
   * starting viewport (legacy tier 2) so each tree doesn't start from a
   * continental-US view. */
  siteView?: { lat: number; lng: number } | null;
  /** The site's state, "west,south,east,north": where the picker starts when the site has no coordinates. */
  stateBounds?: string;
  /** Rendered in the card below the form (the tree's photo gallery, P3-08). */
  children?: ReactNode;
}

export function TreeForm({
  tripId,
  tree,
  trunks,
  redisplay,
  isRemovable,
  opened,
  errorKey,
  siteView,
  stateBounds,
  children,
}: TreeFormProps) {
  const isRedisplayForThisTree = redisplay !== null;
  const input = isRedisplayForThisTree ? redisplay!.input : defaultInputFor(tree);
  const requiredErrors = redisplay?.requiredErrors ?? [];
  const optionalErrors = redisplay?.optionalErrors ?? [];
  const trunkErrorsById = redisplay?.trunkErrors ?? {};
  // D-043: multi-trunk isn't offered for now. A tree already saved as one keeps
  // its fields, so editing it doesn't drop its trunks.
  const savedAsMulti = tree.type === ImportTreeType.MultiTrunk;
  const isMulti = savedAsMulti && input.treeType === ImportTreeType.MultiTrunk;

  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      {/* The form carries an id so page-level controls (Add tree, Continue)
          can join it via the `form` attribute and save-then-act instead of
          discarding the open form's fields (UX audit 2026-07 P0). */}
      <form action={saveTreeAction} id={`tree-form-${tree.id}`} className="space-y-4">
        <FormGuard
          savedValues={JSON.stringify([input, trunks])}
          unsaved={redisplay !== null && !redisplay.fromSaved}
          opened={opened}
          errorKey={errorKey}
        />
        <input type="hidden" name="tripId" value={tripId} />
        <input type="hidden" name="treeId" value={tree.id} />
        <input type="hidden" name="ignoreOptionalErrors" value={optionalErrors.length > 0 ? "true" : "false"} />
        <input type="hidden" name="trunkIds" value={trunks.map((t) => t.id).join(",")} />

        {savedAsMulti ? (
          <div className="space-y-1">
            <span className="block text-sm font-medium">Tree type</span>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="treeType"
                  value={ImportTreeType.SingleTrunk}
                  defaultChecked={!isMulti}
                  className="accent-primary"
                />
                Single trunk
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="treeType"
                  value={ImportTreeType.MultiTrunk}
                  defaultChecked={isMulti}
                  className="accent-primary"
                />
                Multi trunk
              </label>
            </div>
          </div>
        ) : (
          <input type="hidden" name="treeType" value={ImportTreeType.SingleTrunk} />
        )}

        <SpeciesFields
          treeId={tree.id}
          commonName={input.commonName}
          scientificName={input.scientificName}
          commonNameError={fieldError(requiredErrors, "commonName")}
          scientificNameError={fieldError(requiredErrors, "scientificName")}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`height-${tree.id}`} className="text-sm font-medium">
              Height <span className="text-muted-foreground">(e.g. 100&apos;, 12&apos; 6&apos;&apos;, 30.48 m)</span>
            </label>
            <Input id={`height-${tree.id}`} name="height" defaultValue={input.height} aria-invalid={!!(fieldError(requiredErrors, "height") ?? fieldError(optionalErrors, "height"))} aria-describedby="height-error" />
            <ErrorText id="height-error" message={fieldError(requiredErrors, "height") ?? fieldError(optionalErrors, "height")} />
          </div>
          <div className="space-y-1">
            <label htmlFor={`heightMeasurementMethod-${tree.id}`} className="text-sm font-medium">
              Height measurement method
            </label>
            <select
              id={`heightMeasurementMethod-${tree.id}`}
              name="heightMeasurementMethod"
              defaultValue={input.heightMeasurementMethod}
              className={selectClassName}
            >
              {HEIGHT_MEASUREMENT_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`girth-${tree.id}`} className="text-sm font-medium">
              {isMulti ? "Combined girth" : "Girth"}{" "}
              <span className="text-muted-foreground">(e.g. 8&apos; 6&apos;&apos;, 2.59 m)</span>
            </label>
            <Input id={`girth-${tree.id}`} name="girth" defaultValue={input.girth} aria-invalid={!!(fieldError(requiredErrors, "girth") ?? fieldError(optionalErrors, "girth"))} aria-describedby="girth-error" />
            <ErrorText id="girth-error" message={fieldError(requiredErrors, "girth") ?? fieldError(optionalErrors, "girth")} />
          </div>
          {isMulti ? (
            <div className="space-y-1">
              <label htmlFor={`combinedGirthNumberOfTrunks-${tree.id}`} className="text-sm font-medium">
                Number of trunks in combined girth
              </label>
              <Input
                id={`combinedGirthNumberOfTrunks-${tree.id}`}
                name="combinedGirthNumberOfTrunks"
                defaultValue={input.combinedGirthNumberOfTrunks}
                aria-invalid={!!fieldError(requiredErrors, "combinedGirthNumberOfTrunks")}
                aria-describedby="combinedGirthNumberOfTrunks-error"
              />
              <ErrorText id="combinedGirthNumberOfTrunks-error" message={fieldError(requiredErrors, "combinedGirthNumberOfTrunks")} />
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`crownSpread-${tree.id}`} className="text-sm font-medium">
              Crown spread <span className="text-muted-foreground">(e.g. 60&apos;, 18.3 m)</span>
            </label>
            <Input id={`crownSpread-${tree.id}`} name="crownSpread" defaultValue={input.crownSpread} aria-invalid={!!(fieldError(requiredErrors, "crownSpread") ?? fieldError(optionalErrors, "crownSpread"))} aria-describedby="crownSpread-error" />
            <ErrorText id="crownSpread-error" message={fieldError(requiredErrors, "crownSpread") ?? fieldError(optionalErrors, "crownSpread")} />
          </div>
          <div className="space-y-1">
            <label htmlFor={`elevation-${tree.id}`} className="text-sm font-medium">
              Elevation <span className="text-muted-foreground">(e.g. 1200 ft, 366 m)</span>
            </label>
            <Input id={`elevation-${tree.id}`} name="elevation" defaultValue={input.elevation} aria-invalid={!!fieldError(requiredErrors, "elevation")} aria-describedby="elevation-error" />
            <ErrorText id="elevation-error" message={fieldError(requiredErrors, "elevation")} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor={`status-${tree.id}`} className="text-sm font-medium">
              Status
            </label>
            <select id={`status-${tree.id}`} name="status" defaultValue={input.status} className={selectClassName}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor={`ageClass-${tree.id}`} className="text-sm font-medium">
              Age class
            </label>
            <select id={`ageClass-${tree.id}`} name="ageClass" defaultValue={input.ageClass} className={selectClassName}>
              {AGE_CLASS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor={`ageType-${tree.id}`} className="text-sm font-medium">
              Age type
            </label>
            <select id={`ageType-${tree.id}`} name="ageType" defaultValue={input.ageType} className={selectClassName}>
              {AGE_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={`age-${tree.id}`} className="text-sm font-medium">
            Age (years)
          </label>
          <Input id={`age-${tree.id}`} name="age" defaultValue={input.age} aria-invalid={!!fieldError(requiredErrors, "age")} aria-describedby="age-error" />
          <ErrorText id="age-error" message={fieldError(requiredErrors, "age")} />
        </div>

        {isMulti ? (
          <div className="space-y-1">
            <label htmlFor={`formType-${tree.id}`} className="text-sm font-medium">
              Form type
            </label>
            <select id={`formType-${tree.id}`} name="formType" defaultValue={input.formType} className={selectClassName}>
              {MULTI_TRUNK_FORM_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ErrorText id="formType-error" message={fieldError(requiredErrors, "formType")} />
          </div>
        ) : null}

        <div className="space-y-1">
          <label htmlFor={`terrainType-${tree.id}`} className="text-sm font-medium">
            Terrain type
          </label>
          <select id={`terrainType-${tree.id}`} name="terrainType" defaultValue={input.terrainType} className={selectClassName}>
            {TERRAIN_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`coordinates-${tree.id}`} className="text-sm font-medium">
            Coordinates
          </label>
          <p className="text-xs text-muted-foreground">
            E.g. {COORDINATE_EXAMPLES}. A Google Maps link works too.
          </p>
          <div className="flex gap-2">
            <Input
              id={`coordinates-${tree.id}`}
              name="coordinates"
              defaultValue={input.coordinates}
              aria-invalid={!!fieldError(requiredErrors, "coordinates") || !!fieldError(optionalErrors, "coordinates")}
              aria-describedby="coordinates-error coordinates-warning"
            />
            <CoordinatePicker targetInputId={`coordinates-${tree.id}`} initialView={siteView} initialBounds={stateBounds} />
          </div>
          <ErrorText id="coordinates-error" message={fieldError(requiredErrors, "coordinates")} />
          <ErrorText id="coordinates-warning" message={fieldError(optionalErrors, "coordinates")} />
        </div>

        <div className="space-y-1">
          <label htmlFor={`generalComments-${tree.id}`} className="text-sm font-medium">
            Comments
          </label>
          <Textarea
            id={`generalComments-${tree.id}`}
            name="generalComments"
            defaultValue={input.generalComments}
            rows={3}
            aria-invalid={!!fieldError(requiredErrors, "generalComments")}
            aria-describedby="generalComments-error"
          />
          <ErrorText id="generalComments-error" message={fieldError(requiredErrors, "generalComments")} />
        </div>

        {isMulti ? (
          <div className="space-y-3 rounded-r-md border-l-4 border-primary/30 bg-muted/30 p-3">
            <h5 className="text-sm font-medium text-primary">Trunks</h5>
            {trunks.length === 0 ? <p className="text-sm text-muted-foreground">No trunks added yet.</p> : null}
            {trunks.map((trunk, trunkIndex) => {
              const trunkInput = redisplay?.trunkInputs[trunk.id] ?? defaultTrunkInputFor(trunk);
              const errors = trunkErrorsById[trunk.id];
              return (
                <div
                  key={trunk.id}
                  className="grid grid-cols-1 gap-3 border-t border-border/70 pt-3 first:border-t-0 first:pt-0 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <div className="space-y-1">
                    <label htmlFor={`trunk_${trunk.id}_girth`} className="text-xs font-medium">
                      Girth
                    </label>
                    <Input
                      id={`trunk_${trunk.id}_girth`}
                      name={`trunk_${trunk.id}_girth`}
                      defaultValue={trunkInput.girth}
                      aria-invalid={!!trunkFieldError(errors, "girth")}
                      aria-describedby={`trunk_${trunk.id}_girth-error`}
                    />
                    <ErrorText id={`trunk_${trunk.id}_girth-error`} message={trunkFieldError(errors, "girth")} />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`trunk_${trunk.id}_girthMeasurementHeight`} className="text-xs font-medium">
                      Girth height
                    </label>
                    <Input
                      id={`trunk_${trunk.id}_girthMeasurementHeight`}
                      name={`trunk_${trunk.id}_girthMeasurementHeight`}
                      defaultValue={trunkInput.girthMeasurementHeight}
                      aria-invalid={!!trunkFieldError(errors, "girthMeasurementHeight")}
                      aria-describedby={`trunk_${trunk.id}_girthMeasurementHeight-error`}
                    />
                    <ErrorText id={`trunk_${trunk.id}_girthMeasurementHeight-error`} message={trunkFieldError(errors, "girthMeasurementHeight")} />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`trunk_${trunk.id}_height`} className="text-xs font-medium">
                      Height
                    </label>
                    <Input
                      id={`trunk_${trunk.id}_height`}
                      name={`trunk_${trunk.id}_height`}
                      defaultValue={trunkInput.height}
                      aria-invalid={!!trunkFieldError(errors, "height")}
                      aria-describedby={`trunk_${trunk.id}_height-error`}
                    />
                    <ErrorText id={`trunk_${trunk.id}_height-error`} message={trunkFieldError(errors, "height")} />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`trunk_${trunk.id}_trunkComments`} className="text-xs font-medium">
                      Comments
                    </label>
                    <Input
                      id={`trunk_${trunk.id}_trunkComments`}
                      name={`trunk_${trunk.id}_trunkComments`}
                      defaultValue={trunkInput.trunkComments}
                      aria-invalid={!!trunkFieldError(errors, "trunkComments")}
                      aria-describedby={`trunk_${trunk.id}_trunkComments-error`}
                    />
                    <ErrorText id={`trunk_${trunk.id}_trunkComments-error`} message={trunkFieldError(errors, "trunkComments")} />
                  </div>
                  {/* Ordinal label (raw DB ids leaked before), confirm like
                      every other destructive control, and save-first: this
                      submits the whole tree form with a remove intent, so
                      typed values survive the removal round-trip. */}
                  <div className="flex items-end justify-end sm:col-span-2 lg:col-span-4">
                    <ConfirmSubmitButton
                      name="intent"
                      value={`saveAndRemoveTrunk:${trunk.id}`}
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      message={`Remove trunk ${trunkIndex + 1}? Its measurements will be deleted.`}
                    >
                      Remove trunk {trunkIndex + 1}
                    </ConfirmSubmitButton>
                  </div>
                </div>
              );
            })}
            {/* Save-first Add trunk (UX audit 2026-07 P0): submits the open
                tree form with an add intent -- the server saves the typed
                fields, then inserts the trunk. The old standalone form threw
                away everything typed since the last save. */}
            <Button type="submit" name="intent" value="saveAndAddTrunk" variant="secondary" size="sm">
              Add trunk
            </Button>
          </div>
        ) : null}

        {/* `Model.HasOptionalErrors ? "Save, ignoring optional errors" : "Save"`
            (TreePartial.cshtml:49-51). The hidden `ignoreOptionalErrors` above
            carries the choice, so once a warning has been shown, Continue, Add
            tree and other trees' Edit get past it too, as on the Sites step. */}
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            type="submit"
            name="intent"
            value="save"
            className={cn(optionalErrors.length > 0 && "bg-amber-600 text-white hover:bg-amber-600/90")}
          >
            {optionalErrors.length > 0 ? "Save, ignoring optional errors" : "Save"}
          </Button>
          {isRemovable ? (
            <ConfirmSubmitButton formAction={removeTreeAction} variant="destructive" message="Remove this tree?">
              Remove
            </ConfirmSubmitButton>
          ) : null}
        </div>
      </form>
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}
