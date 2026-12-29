"use server";

// Trees-step server actions -- task P3-05 (doc 05 §P3-05). Ports
// `ImportController.Trees(...)`'s inner-action dispatch (`ImportController.cs
// :332-363`) onto one server action per inner action, matching the Trip
// step's `actions.ts` conventions (redirect-with-`?state=` redisplay on
// validation failure, re-run `assertTripEditable` on every POST since a
// hidden `tripId`/`treeId`/`trunkId` field is attacker-controlled input, not
// just trusted from the page's own GET-time check).
import { sealState } from "@/lib/redisplay-state";
import { redirect } from "next/navigation";
import { formText } from "@/lib/form-text";
import { auth } from "@/auth";
import { asAppSession } from "@/auth.config";
import { TripAccessError, assertTripEditable, listImportSites } from "@/db/queries/import-drafts.sql";
import {
  TreeAccessError,
  addTrunk,
  createSingleTrunkTree,
  getTree,
  initializeTreesForTrip,
  listAllSiteTreesForTrip,
  removeTree,
  removeTrunk,
  updateTree,
  updateTrunk,
} from "@/db/queries/import-trees.sql";
import { defaultSql, withTransaction } from "@/db/queries/sql-tag";
import { treeRecordToStepInput } from "@/lib/import-finish";
import {
  ImportTreeType,
  TreeAgeClass,
  TreeAgeType,
  TreeFormType,
  TreeHeightMeasurementMethod,
  TreeStatus,
  TreeTerrainType,
  buildTreeStep,
  buildTrunkInput,
  type TreeFieldError,
  type TreeStepInput,
  type TrunkFieldError,
  type TrunkInput,
} from "@/lib/import-trees";
import { deletePhotoBlobs } from "@/app/photos/_lib/store";

async function requireEditableTrip(tripIdRaw: string): Promise<{ tripId: number; userId: number }> {
  const tripId = Number(tripIdRaw);
  const session = asAppSession(await auth());
  if (!session) {
    redirect(`/account/login?callbackUrl=${encodeURIComponent(`/import/${tripIdRaw}/trees`)}`);
  }
  try {
    await assertTripEditable(tripId, session.userId, session.roles);
  } catch (err) {
    if (err instanceof TripAccessError) redirect(`/import/${tripId}/trees`);
    throw err;
  }
  return { tripId, userId: session.userId };
}

// ---------------------------------------------------------------------------
// Redisplay state (mirrors app/import/[tripId]/trip/actions.ts's `?state=`
// pattern, extended with the trunk sub-form's per-row errors).
// ---------------------------------------------------------------------------

export interface TreeRedisplayState {
  input: TreeStepInput;
  trunkInputs: Record<number, TrunkInput>;
  requiredErrors: TreeFieldError[];
  optionalErrors: TreeFieldError[];
  trunkErrors: Record<number, TrunkFieldError[]>;
  /** `input` is the stored tree (Continue found it incomplete), not a rejected edit. */
  fromSaved?: boolean;
}

function encodeState(state: TreeRedisplayState): string {
  return sealState(state);
}

function editUrl(tripId: number, treeId: number, state?: TreeRedisplayState): string {
  const base = `/import/${tripId}/trees?edit=${treeId}`;
  return state ? `${base}&state=${encodeState(state)}` : base;
}

// ---------------------------------------------------------------------------
// Add tree -- `AddTree` (ImportController.cs:275-291): always
// `site.AddSingleTrunkTree()`. New trees start "editing" (their blank
// CommonName fails Required validation -- `ImportMapping.cs:85-86`'s
// `IsEditing` derivation), so this redirects straight into edit mode.
// ---------------------------------------------------------------------------

export async function addTreeAction(formData: FormData): Promise<void> {
  const tripIdRaw = formText(formData, "tripId");
  const siteId = Number(formData.get("siteId") ?? "");
  const { tripId, userId } = await requireEditableTrip(tripIdRaw);

  await initializeTreesForTrip(tripId, new Date());
  redirect(await newTreeUrl(tripId, siteId, userId));
}

/** Adds a tree and returns where to edit it, or the Trees page if the site is gone. */
async function newTreeUrl(tripId: number, siteId: number, userId: number): Promise<string> {
  try {
    return editUrl(tripId, await createSingleTrunkTree(tripId, siteId, userId, new Date()));
  } catch (err) {
    if (err instanceof TreeAccessError) return `/import/${tripId}/trees`;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Remove tree -- `Site.RemoveTree` (Site.cs:128-129) + trunk cascade.
// ---------------------------------------------------------------------------

export async function removeTreeAction(formData: FormData): Promise<void> {
  const tripIdRaw = formText(formData, "tripId");
  const treeId = Number(formData.get("treeId") ?? "");
  const { tripId } = await requireEditableTrip(tripIdRaw);

  await removeTreeIfPresent(tripId, treeId);
  redirect(`/import/${tripId}/trees`);
}

async function removeTreeIfPresent(tripId: number, treeId: number): Promise<void> {
  try {
    await deletePhotoBlobs(await removeTree(tripId, treeId, new Date()));
  } catch (err) {
    if (!(err instanceof TreeAccessError)) throw err;
  }
}

// ---------------------------------------------------------------------------
// Save tree -- `SaveTree` (ImportController.cs:236-264): Required tag always
// blocks; Optional tag blocks unless the "ignoring optional errors" button
// was used (`saveUnlessOptionalErrors` param -> here, `intent` form field).
//
// Save-first intents (UX audit 2026-07 P0): the old standalone Add-trunk/
// Remove-trunk/Add-tree/Continue forms silently discarded everything typed
// into the open tree form. Every one of those controls now submits THIS
// action with a compound `intent` -- the typed fields are validated and
// saved (or redisplayed with errors, values intact) before the follow-up
// mutation/navigation runs:
//   saveAndAddTrunk            save, then addTrunk, back to edit
//   saveAndRemoveTrunk:{id}    save (excluding that trunk), remove it
//   saveAndAddTree:{siteId}    save, then create a tree in that site
//   saveAndContinue            save, then run the Continue gate below
//   removeTree:{id}            remove another tree; nothing here is saved or lost
// ---------------------------------------------------------------------------

function readTreeInput(formData: FormData): TreeStepInput {
  return {
    treeType: Number(formData.get("treeType")) === ImportTreeType.MultiTrunk ? ImportTreeType.MultiTrunk : ImportTreeType.SingleTrunk,
    commonName: formText(formData, "commonName"),
    scientificName: formText(formData, "scientificName"),
    status: Number(formData.get("status") ?? TreeStatus.NotSpecified) as TreeStatus,
    ageClass: Number(formData.get("ageClass") ?? TreeAgeClass.NotSpecified) as TreeAgeClass,
    ageType: Number(formData.get("ageType") ?? TreeAgeType.NotSpecified) as TreeAgeType,
    age: formText(formData, "age"),
    height: formText(formData, "height"),
    heightMeasurementMethod: Number(
      formData.get("heightMeasurementMethod") ?? TreeHeightMeasurementMethod.NotSpecified,
    ) as TreeHeightMeasurementMethod,
    girth: formText(formData, "girth"),
    combinedGirthNumberOfTrunks: formText(formData, "combinedGirthNumberOfTrunks"),
    crownSpread: formText(formData, "crownSpread"),
    elevation: formText(formData, "elevation"),
    terrainType: Number(formData.get("terrainType") ?? TreeTerrainType.NotSpecified) as TreeTerrainType,
    formType: Number(formData.get("formType") ?? TreeFormType.Multi) as TreeFormType,
    coordinates: formText(formData, "coordinates"),
    generalComments: formText(formData, "generalComments"),
  };
}

function readTrunkInput(formData: FormData, trunkId: number): TrunkInput {
  return {
    girth: formText(formData, `trunk_${trunkId}_girth`),
    girthMeasurementHeight: formText(formData, `trunk_${trunkId}_girthMeasurementHeight`),
    height: formText(formData, `trunk_${trunkId}_height`),
    trunkComments: formText(formData, `trunk_${trunkId}_trunkComments`),
  };
}

export async function saveTreeAction(formData: FormData): Promise<void> {
  const tripIdRaw = formText(formData, "tripId");
  const treeId = Number(formData.get("treeId") ?? "");
  const { tripId, userId } = await requireEditableTrip(tripIdRaw);

  const existing = await getTree(tripId, treeId);
  if (!existing) redirect(`/import/${tripId}/trees`);

  const intent = String(formData.get("intent") ?? "save");
  // A trunk being removed is excluded from validation AND the update loop:
  // requiring a trunk's values to validate before it can be deleted would
  // trap users behind errors on a row they're discarding.
  const removingTrunkId = intent.startsWith("saveAndRemoveTrunk:")
    ? Number(intent.slice("saveAndRemoveTrunk:".length))
    : null;

  const trunkIdsRaw = formText(formData, "trunkIds");
  const input = readTreeInput(formData);
  // Switching to single trunk deletes the trunks, so their fields don't count.
  const trunkIds = (input.treeType === ImportTreeType.MultiTrunk ? trunkIdsRaw : "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0 && n !== removingTrunkId);

  const trunkInputs: Record<number, TrunkInput> = {};
  for (const id of trunkIds) trunkInputs[id] = readTrunkInput(formData, id);

  // TreeBase.OptionalValidate's first clause needs the containing site's
  // coordinates (TreeBase.cs:136-141) -- fetched here, not owned by this
  // file's CRUD surface (see import-trees.sql.ts header) -- reuses the Sites
  // step's own `listImportSites`.
  const sites = await listImportSites(tripId);
  const site = sites.find((s) => s.id === existing.siteId);
  const siteCoordinates =
    site && site.latitudeInputFormat !== 1 && site.longitudeInputFormat !== 1
      ? { totalDegreesLat: site.latitude, totalDegreesLng: site.longitude }
      : undefined;

  const { normalized, requiredErrors, optionalErrors } = buildTreeStep(input, trunkIds.length, { siteCoordinates });

  const trunkErrors: Record<number, TrunkFieldError[]> = {};
  const normalizedTrunks: Record<number, ReturnType<typeof buildTrunkInput>["normalized"]> = {};
  for (const id of trunkIds) {
    const { normalized: n, errors } = buildTrunkInput(trunkInputs[id]!);
    normalizedTrunks[id] = n;
    if (errors.length > 0) trunkErrors[id] = errors;
  }

  // Removing another tree must neither lose what is typed here nor wait for it
  // to be valid: hand it back unsaved.
  if (intent.startsWith("removeTree:")) {
    await removeTreeIfPresent(tripId, Number(intent.slice("removeTree:".length)));
    redirect(
      editUrl(tripId, treeId, { input, trunkInputs, requiredErrors: [], optionalErrors: [], trunkErrors: {} }),
    );
  }

  const hasRequiredErrors = requiredErrors.length > 0 || Object.keys(trunkErrors).length > 0;
  const hasOptionalErrors = optionalErrors.length > 0;

  if (hasRequiredErrors || (hasOptionalErrors && formData.get("ignoreOptionalErrors") !== "true")) {
    redirect(
      editUrl(tripId, treeId, { input, trunkInputs, requiredErrors, optionalErrors, trunkErrors }),
    );
  }

  try {
    await withTransaction(defaultSql(), async (trx) => {
      await updateTree(
        tripId,
        treeId,
        {
          type: normalized.treeType,
          commonName: normalized.commonName,
          scientificName: normalized.scientificName,
          status: normalized.status,
          ageClass: normalized.ageClass,
          ageType: normalized.ageType,
          age: normalized.age,
          height: normalized.height.feet,
          heightInputFormat: normalized.height.inputFormat,
          heightMeasurementMethod: normalized.heightMeasurementMethod,
          girth: normalized.girth.feet,
          girthInputFormat: normalized.girth.inputFormat,
          combinedGirthNumberOfTrunks: normalized.combinedGirthNumberOfTrunks,
          crownSpread: normalized.crownSpread.feet,
          crownSpreadInputFormat: normalized.crownSpread.inputFormat,
          elevation: normalized.elevation.feet,
          elevationInputFormat: normalized.elevation.inputFormat,
          terrainType: normalized.terrainType,
          formType: normalized.formType,
          numberOfTrunks: normalized.numberOfTrunks,
          latitude: normalized.coordinates.latitude.totalDegrees,
          latitudeInputFormat: normalized.coordinates.latitude.inputFormat,
          longitude: normalized.coordinates.longitude.totalDegrees,
          longitudeInputFormat: normalized.coordinates.longitude.inputFormat,
          generalComments: normalized.generalComments,
        },
        new Date(),
        trx,
      );

      for (const id of trunkIds) {
        const n = normalizedTrunks[id]!;
        await updateTrunk(tripId, id, {
          girth: n.girth.feet,
          girthInputFormat: n.girth.inputFormat,
          girthMeasurementHeight: n.girthMeasurementHeight.feet,
          girthMeasurementHeightInputFormat: n.girthMeasurementHeight.inputFormat,
          height: n.height.feet,
          heightInputFormat: n.height.inputFormat,
          trunkComments: n.trunkComments,
        }, new Date(), trx);
      }
    });
  } catch (err) {
    // The tree or a trunk was removed in another tab: show what is there now.
    if (err instanceof TreeAccessError) redirect(editUrl(tripId, treeId));
    throw err;
  }

  // Follow-up mutation/navigation for the compound intents (fields are
  // safely persisted by this point).
  if (intent === "saveAndAddTrunk") {
    try {
      await addTrunk(tripId, treeId, userId, new Date());
    } catch (err) {
      if (!(err instanceof TreeAccessError)) throw err;
    }
    redirect(editUrl(tripId, treeId));
  }
  if (removingTrunkId !== null) {
    try {
      await removeTrunk(tripId, removingTrunkId, new Date());
    } catch (err) {
      if (!(err instanceof TreeAccessError)) throw err;
    }
    redirect(editUrl(tripId, treeId));
  }
  if (intent.startsWith("saveAndAddTree:")) {
    const targetSiteId = Number(intent.slice("saveAndAddTree:".length));
    redirect(await newTreeUrl(tripId, targetSiteId, userId));
  }
  if (intent.startsWith("saveAndEdit:")) {
    redirect(editUrl(tripId, Number(intent.slice("saveAndEdit:".length))));
  }
  if (intent === "saveAndContinue") {
    await redirectPastTreesGate(tripId);
  }

  redirect(`/import/${tripId}/trees`);
}

// ---------------------------------------------------------------------------
// Continue -- `SaveTrees` (ImportController.cs:310-329). Simplified gate (see
// this task's report): every tree row this step's own Save persists is
// already Required-tag valid at the moment it's written (saveTreeAction
// above enforces that before any UPDATE runs); the only way an invalid row
// can still be sitting in `import_trees` is a just-created, never-yet-saved
// tree, whose `common_name` is still the `''` `SingleTrunkTree.Create()`
// default (TreeBase.cs:103's `NotEmptyOrWhitesapce` is the one Required rule
// blank defaults actually violate -- every other default is a valid, merely
// Unspecified value). Checking for that is a faithful, much cheaper proxy
// for re-running full per-field validation across every tree in the trip.
// ---------------------------------------------------------------------------

async function redirectPastTreesGate(tripId: number): Promise<never> {
  // Reopen the first incomplete tree with its error, rather than a banner
  // that doesn't say which tree it means.
  const treesBySite = await listAllSiteTreesForTrip(tripId);
  for (const site of await listImportSites(tripId)) {
    for (const tree of treesBySite[site.id] ?? []) {
      const input = treeRecordToStepInput(tree);
      const requiredErrors = buildTreeStep(input, 0).requiredErrors.filter((e) => e.field === "commonName");
      if (requiredErrors.length > 0) {
        redirect(
          editUrl(tripId, tree.id, {
            input,
            trunkInputs: {},
            requiredErrors,
            optionalErrors: [],
            trunkErrors: {},
            fromSaved: true,
          }),
        );
      }
    }
  }
  redirect(`/import/${tripId}/review`);
}

export async function continueAction(formData: FormData): Promise<void> {
  const tripIdRaw = formText(formData, "tripId");
  const { tripId } = await requireEditableTrip(tripIdRaw);

  await initializeTreesForTrip(tripId, new Date());
  await redirectPastTreesGate(tripId);
}
