/**
 * GET /photos/{id}/{size?} -- port of `PhotosController.ViewPhoto`
 * (`TMD/Controllers/PhotosController.cs:24-33`), doc 01 §1/§11, doc 03
 * P1-12, doc 07 §5.5.
 *
 * `size` is an optional catch-all (`[[...size]]`) so `/photos/{id}` alone
 * resolves too, matching legacy's `size` parameter defaulting to
 * `PhotoSize.Original` when the route segment is absent. Only a single
 * extra segment is meaningful (legacy's route is `Photos/{id}/{size}`,
 * exactly one optional segment) -- more than one, or a segment that
 * doesn't case-insensitively match one of the 11 `PhotoSize` enum names,
 * is treated as not-found. (Legacy's own behavior for an unparseable
 * `PhotoSize` route value is an ASP.NET MVC model-binding edge case with
 * no clear single answer -- not replicated; 404 is this port's own,
 * documented choice for that edge, distinct from the id-not-viewable case
 * below, which legacy DOES have a definite, faithfully-ported answer for.)
 *
 * AUTHORIZATION / MISSING-ID BEHAVIOR -- see `_lib/lookup.ts`'s header for
 * the full trace through legacy: an id with no viewable
 * `photo_references` row (which includes every id today -- `photos` and
 * `photo_references` both have zero rows in the current production dump)
 * gets legacy's `UnauthorizedResult` (403), NOT the missing-file
 * fallback-icon path. That icon fallback is a DIFFERENT case: an existing,
 * viewable photo row whose underlying blob is missing from the store
 * (`_lib/store.ts`) -- unreachable with today's data, but implemented here
 * for forward correctness once real photos exist.
 *
 * VARIANT CACHE (D-008, D-022) -- a variant is generated with sharp the
 * first time it is requested and written back to the store at
 * `photos/{id}/{size}`; later requests serve the cached bytes. Variants
 * rendered from the fallback icon are never cached, and a failed
 * write-back only costs a regeneration next time (it never fails the
 * response).
 *
 * CACHE-CONTROL -- doc 03 P1-12 calls for a long `Cache-Control` on
 * successful image responses. The 403 response is explicitly NOT cached,
 * and an import-draft photo only its trip's editor may see (P3-08) is
 * cached privately and briefly, since Finish or Remove changes who may see
 * it.
 */
import { NextResponse } from "next/server";
import {
  canonicalizePhotoSizeName,
  normalizePhotoBuffer,
  type PhotoOutputFormat,
} from "@/lib/photos/photo-size";
import { createPhotoStoreProvider, getFallbackIconBytes } from "../../_lib/store";
import { findViewablePhoto } from "../../_lib/lookup";
import { auth } from "@/auth";
import { asAppSession } from "@/auth.config";
import { parseId } from "@/lib/request-params";

// `PhotoFormat` (TMD.Model/Photos/IPhoto.cs:6-12) -> Content-Type
// (`Photo.ContentType`, Photo.cs:27-39) -> sharp output format.
const PHOTO_FORMAT: Record<number, { contentType: string; sharpFormat: PhotoOutputFormat }> = {
  1: { contentType: "image/jpeg", sharpFormat: "jpeg" },
  2: { contentType: "image/gif", sharpFormat: "gif" },
  3: { contentType: "image/png", sharpFormat: "png" },
};

const LONG_CACHE_CONTROL = "public, max-age=31536000, immutable";
const EDITOR_CACHE_CONTROL = "private, max-age=300";
// The stand-in icon must not outlive the missing file it stands in for.
const FALLBACK_CACHE_CONTROL = "public, max-age=300";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; size?: string[] }> },
) {
  const { id: idParam, size: sizeSegments } = await params;

  const id = parseId(idParam);
  if (id === null) {
    return new NextResponse(null, { status: 404 });
  }

  if (sizeSegments && sizeSegments.length > 1) {
    return new NextResponse(null, { status: 404 });
  }
  const sizeName = canonicalizePhotoSizeName(sizeSegments?.[0] ?? "Original");
  if (!sizeName) {
    return new NextResponse(null, { status: 404 });
  }

  const session = asAppSession(await auth());
  const photo = await findViewablePhoto(id, session ? { userId: session.userId, roles: session.roles } : null);
  if (!photo) {
    // Faithful port of legacy's `UnauthorizedResult` -- see this file's
    // header. Not cached; not a 404 (the id may well exist, just isn't
    // publicly viewable).
    return new NextResponse("Unauthorized", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const formatInfo = PHOTO_FORMAT[photo.format];
  if (!formatInfo) {
    // `PhotoFormat.NotSpecified` (0) or an unrecognized value -- legacy's
    // `Photo.ContentType`/`ImageFormat` getters `throw new
    // NotImplementedException()` here (a 500 in legacy). Validation
    // (`[NotEquals(PhotoFormat.NotSpecified...)]`) means this should never
    // actually occur for a persisted photo.
    return new NextResponse(null, { status: 500 });
  }

  const store = createPhotoStoreProvider();
  let outputBytes = await store.fetchVariant(id, sizeName);
  let isFallback = false;
  if (!outputBytes) {
    const original = await store.fetchOriginal(id);
    isFallback = !original;
    const sourceBytes = original ?? (await getFallbackIconBytes());
    outputBytes = await normalizePhotoBuffer(sourceBytes, sizeName, formatInfo.sharpFormat);
    if (original) {
      try {
        await store.putVariant(id, sizeName, outputBytes, formatInfo.contentType);
      } catch (err) {
        console.error(`photo ${id}: caching the ${sizeName} variant failed`, err);
      }
    }
  }

  return new NextResponse(new Uint8Array(outputBytes), {
    status: 200,
    headers: {
      "Content-Type": formatInfo.contentType,
      "Content-Length": String(outputBytes.length),
      "Cache-Control": !photo.isPublic ? EDITOR_CACHE_CONTROL : isFallback ? FALLBACK_CACHE_CONTROL : LONG_CACHE_CONTROL,
    },
  });
}
