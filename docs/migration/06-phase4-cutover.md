# 06 — Phase 4: Cutover & decommission

Checklist:

- [x] P4-01 redirect map implemented + tested — *lib/legacy-redirects.ts
      driven directly off parity/normalize.ts's equivalence table (no
      transcription; Edge-safe), case-insensitive middleware matching, all
      doc shapes incl. nested-parens species + scoped species + 302
      exports + token routes; 54 table-driven tests, redirects parity
      category 6/6. Deliberate exclusions documented in the file header
      (bare /Browse 404s in legacy itself; per-entity /Map/{id}/*Marker
      has no new target). Note: Next edge middleware rejects bare relative
      Location headers — NextResponse.redirect used, still emits relative
      on the wire, D-017 intact.*
- [ ] P4-02 write freeze + final delta sync
- [ ] P4-03 DNS cutover
- [ ] P4-04 post-cutover verification + monitoring window
- [ ] P4-05 Azure teardown + archives

## P4-01 Legacy URL redirects

Implement in Next.js middleware (patterns with spaces/parens need runtime
matching; `next.config` redirects can't express them all). Source of truth
is the URL-equivalence table in `web/parity/normalize.ts` — same table,
now emitting 301s. Must handle:

- `/Browse/Trees/{id}/Details` → `/trees/{id}` (same for Sites/States)
- `/Browse/Species/{bn} ({cn})/Details` → `/species/{slug}` — decode both
  raw-space and `%20`/`+` encodings; parenthesis-in-name edge cases (a
  common name containing parens) resolved by **last** ` (` split, matching
  the legacy route binder; unresolvable → 404 page with search box
- scoped species (`/Browse/Sites/{id}/Species/...`) → `/species/{slug}?site={id}`
- `/Browse/Locations`, `/Browse/Species`, `/Browse` → new list pages
- `/Export/...` all eight shapes → `/export/...` equivalents (**302**, and
  the target still serves the same CSV)
- `/Map`, `/Map/AllMarkers`, marker/info URLs → new routes (marker JSON
  URLs get 301s too; any cached legacy clients die at DNS switch anyway)
- `/Photos/{id}/{size}` → `/photos/{id}/{size}`
- `/Account/{token}/CompleteRegistration|CompletePasswordAssistance` →
  new token routes (emailed links!)
- `/Search?term=` → `/search?term=`
- case-insensitivity: legacy IIS routes were case-insensitive — middleware
  matches case-insensitively
- everything else → 404

Tests: table-driven over every mapped shape (incl. encoding variants) +
parity category `redirects` (doc 07 §5.6).

## P4-02 Freeze & final sync

1. Announce read-only window to users (site banner on legacy — repo owner).
2. Repo owner disables Import role writes on legacy (maintenance mode
   switch in Web.config) — reads stay up.
3. Re-run the dump (P0-03) → diff against Neon with the data-parity suite
   → apply the delta (ETL upsert mode `--delta`: insert missing Ids,
   update changed rows, report deletes for manual review).
   Implemented 2026-11-20 in `web/scripts/etl/delta.ts`:
   `tsx scripts/migrate-data.ts --delta [--preview] [--apply-deletes]`.
   One transaction (any failure rolls the whole sync back); `--preview`
   reports and rolls back; deletes happen only with `--apply-deletes`,
   children first. Report: `web/parity/reports/etl-delta-<timestamp>.json`.
4. Photo delta: copy blobs for new photo Ids.
5. Data-parity aggregates re-run → zero diff. Re-capture the `exports` and
   `markers` snapshot categories and re-verify against the new app (data
   changed since Phase 1's gate).

### Repeated syncs before cutover (ongoing comparison)

The delta sync is idempotent, so it can run after every fresh dump to keep
Neon matching live while the new app keeps changing. Each round:

1. `dump-legacy.ps1` (Windows, read-only Azure SQL login) → `parity/dumps/`
   plus fresh `parity/snapshots/derived/`.
2. `migrate-data.ts --delta --apply-deletes` (needs only `DATABASE_URL`).
   This makes Neon a mirror of the dump: rows written only in the new app
   are removed, and rows it shares an id with are overwritten. Use plain
   `--delta` (deletes reported, not applied) once the new app takes real
   writes.
3. `migrate-photos.ts --skip-existing` for photos added since the last
   round.
4. `parity/data/verify-data.ts` (should be zero diff by construction) and
   `parity/data/verify-derived.ts` (legacy's computed metrics vs the new
   app's recompute: the real accuracy check).
5. For page-level parity, re-capture the live site
   (`parity/capture.ts --refresh`, close in time to the dump so they agree)
   and run `parity/verify.ts` against the deployed app.

Steps 1 and 2 also run as one GitHub Actions job, "Sync live data into the
new app" (`.github/workflows/sync-legacy-data.yml`): `preview` reports and
rolls back, `apply` commits, and the delta report is attached to the run.
It runs `dump-legacy.ps1` under pwsh 7 with go-sqlcmd on an Ubuntu runner
(CI's `dump-script` job checks that path), so it needs the legacy login in
the `production-db` environment and the Azure SQL firewall open to GitHub's
runners. The table dumps stay on the runner and are deleted at the end.

## P4-03 DNS

- `treesdb.org` and `www` are already on the Vercel project (the bare domain
  redirects to `www`). Lower TTL a day ahead; switch A/CNAME; keep the legacy
  App Service running (it still serves stragglers on cached DNS, read-only).
- Once DNS has switched, change `NEXT_PUBLIC_SITE_URL` (production) from
  `https://treesdb.vercel.app` to `https://www.treesdb.org` and redeploy.
  Sign-up and password-reset emails build their links from it. Don't remove it
  before the switch: Vercel would then supply the treesdb.org address, and the
  links would open the legacy site.
- Members can only log in by email (D-042), so check before the switch that
  Resend's sending limit covers a busy day. Codes are limited by address and by
  visitor (D-047). `PASSWORD_LOGIN=1` brings passwords back.
- HSTS + HTTP→HTTPS on Vercel (default).

## Backups and rollback

Before the switch:

1. Create a Neon branch of the production database named `before-cutover`. It is
   a full copy to go back to. Neon's point-in-time restore also covers recent
   changes, but only for the plan's history window: check its length first.
2. Take a dump that doesn't depend on Neon, and store it somewhere private (it
   holds emails and password hashes):
   `pg_dump "$DATABASE_URL_UNPOOLED" --format=custom --no-owner --file=treesdb.dump`
3. Restore that dump into an empty local database with `pg_restore --no-owner
   --exit-on-error`, and compare `web/scripts/maintenance/table-fingerprints.sql`
   on both. A backup counts only once it has been restored. Rehearsed on
   2027-01-02 with the local copy: identical, in seconds.
4. Photos aren't in the database. Keep the legacy photo container until P4-05.

If something goes wrong:

| Problem | What to do | What is lost |
|---|---|---|
| A bad release | Vercel: promote the previous production deployment | Nothing. If the release came with a migration, first check that the older code works with the new schema |
| Damaged or deleted data | Restore a Neon branch from just before the damage, check it, then point the app at it | Changes made since that moment |
| The new site isn't usable | Point DNS back to the legacy App Service and turn its imports back on | Trips imported into the new app since the switch: nothing copies them back, so export them first and re-enter them |

The last row gets more expensive with every new trip, so decide on it within the
first days. While legacy is still the live site, a delta sync can also refill the
new database from it (P4-02).

## P4-04 Post-cutover

- Production smoke: parity `exports` + `markers` categories against
  `https://treesdb.org`; redirect suite against production; login smoke
  (repo owner); one real import end-to-end (repo owner submits a small
  trip; verify merge + metrics + map).
- Watch Sentry + Vercel logs for 2 weeks; 404 log review at day 2 and day
  14 → add any missed legacy URL shapes to the redirect map.

## P4-05 Teardown & archives (repo owner, after the monitoring window)

- Final `.bacpac` export of Azure SQL → cold storage (repo owner's
  choice; R2 works). Keep forever.
- Blob container archive → R2 `legacy-archive/`.
- Delete App Service, SQL database, storage account, App Service plan.
- Tag the repo `legacy-final` on the pre-migration mainline; the legacy
  projects can then be removed from the default branch in a follow-up
  cleanup (`git rm` TMD* etc.) — history preserves them.
- Update README: new stack, dev setup, link to this plan as historical
  record.
