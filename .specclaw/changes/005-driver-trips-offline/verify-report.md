# Verify report: 005-driver-trips-offline

**Change:** 005-driver-trips-offline (branch `specclaw/005-driver-trips-offline`, stacked on 004)
**Date:** 2026-12-15
**Verdict:** PASS — all 17 acceptance criteria are MET.

The independent verify agent found every acceptance criterion met. It returned
PARTIAL for three gaps outside the acceptance criteria, which are addressed
below under "Resolved after review". Two items remain as follow-ups and are not
gaps against the spec: the offline reload through the service worker has no
test, and the 48 px touch targets are not measured.

## Gates

| Gate | Result | Evidence |
|---|---|---|
| lint | PASS | `eslint .`, clean |
| typecheck | PASS | `npx tsc --noEmit` exit 0 (standalone run after review), and the TypeScript step inside `next build` |
| unit (vitest) | PASS | 19 files, 279/279 |
| pgTAP (live) | PASS | `npm run db:test` 203 passed, 0 failed. This includes `110_driver_trips.sql` (33 assertions). |
| e2e | PASS | `e2e_state: passed`, 49 passed, 11 skipped, 0 failed, run serially by `specclaw-verify collect`. All 3 driver journeys passed on the `driver` (Pixel 7) project. The 11 skips are the usual specs that run on only one of the two projects. |
| build | PASS | Next 16.5 Turbopack. `/driver` and `/manifest.webmanifest` are emitted. `public/sw.js` ships. |

An earlier full run with 3 parallel workers had 2 timeouts in `maintenance.spec.ts`
(60 s page loads on the dev server). A serial re-run passed 3/3. The two E2E
records that the timed-out runs left behind were deleted with the user's
approval, which returned both E2E parts to 10. The verify run left no records
behind.

## Acceptance criteria

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | MET | `110_driver_trips.sql` (d2): options count equals the active vehicles with no open trip; none outside that set; on-trip and broken-down vehicles excluded; all active. Warnings: worst level first, at most 5, ok-level and cleared alerts excluded. |
| AC-2 | MET | 42501 for both functions as fleet manager, owner and anon. Both functions self-check the role. |
| AC-3 | MET | A broken-down vehicle gives 42501. An active vehicle is accepted, and the vehicle becomes `on_trip`. |
| AC-4 | MET | Wrong-vehicle refuel gives 42501. A matching refuel changes 1 row. A refuel on a closed trip gives 42501. |
| AC-5 | MET | A check on a closed trip gives 42501. A check on an open trip is accepted. |
| AC-6 | MET | Replaying the same id with `on conflict do nothing` is accepted and changes nothing (odometer stays 200000). A new id on the `on_trip` vehicle is still refused. |
| AC-7 | MET | `fn_driver_trip_history(5)` returns 5 rows, own trips only, newest first, each with a registration. Another driver sees none of them. |
| AC-8 | MET | `offline/outbox-core.test.ts`: the four `effectiveTrip` cases as written. |
| AC-9 | MET | `outbox-core.test.ts`: synced / failed / pending with the second item refused. A network error leaves the item pending with `attempts` 1, and the others untouched. |
| AC-10 | MET | `features/trips/actions.test.ts`: forbidden, invalid with field errors, ignore-duplicates on `id` and on `trip_id,item`, endTrip replay `ok`, `vehicle_id` taken from the trip read. |
| AC-11 | MET | Schema tests: fuel above tank capacity, 0 litres and a comment over 500 characters are all refused. |
| AC-12 | MET | `tests/e2e/driver.spec.ts`: the top history row reads 450 km, 200 L and exactly `44.44` L/100 km. |
| AC-13 | MET | Offline: the badge shows 3 unsent, there are 3 outbox items, all `pending`. Home shows the trip open after the start and closed after the end. Online: every item is `synced` within 15 s, and history shows the trip. The test asserts `data-state`, not the label text. |
| AC-14 | MET | Button states asserted with and without an open trip. |
| AC-15 | MET | The fleet manager's vehicle page shows `1 Not OK` with title `brakes`. |
| AC-16 | MET | The manifest returns 200 with `start_url` `/driver` and `display` `standalone`, and the page links it. |
| AC-17 | MET | All gates above pass. |

## Deviations (recorded in status.md, spec and design)

1. **Hand-written service worker instead of Serwist.** `@serwist/turbopack`
   needs esbuild, which is not approved, so `public/sw.js` ships (the design
   D7 fallback). Assets are cached on the first online visit, not precached.
2. **`ActionResult` has no `retryable` flag.** Every refusal is final, and a
   thrown error means the phone is offline.
3. **Extra error mappings.** 42501 on checks maps to `tripClosed`, and 42501
   on end maps to `notFound`.
4. **Outbox items carry `ownerId`.** Only the signed-in driver's session lists
   or sends their items, so a shared phone cannot file one driver's trip under
   another driver.
5. **`auth_vehicle_startable(vehicle_id, trip_id)` takes two arguments.** The
   second lets a replay of the driver's own synced start through the insert
   policy.
6. **`040_rls_trips_issues.sql` uses an idle fixture vehicle.** A busy vehicle
   is now refused by RLS before the one-open-trip index can raise 23505.

## Rule compliance

- **Migrations:** only `0016` is added; 0001–0015 are untouched. 0016 writes
  no data, and the before and after live snapshots are identical.
- **Code rules:** no `any`; strings live in `lib/strings.ts`; no service-role
  key; writes run under the driver's session.
- **Security definer functions:** they self-check the role, set
  `search_path`, and have execute revoked from public and anon.
- **Business rules:** distance and L/100 km come from `v_trip_metrics`.
  Odometer and vehicle status stay in Postgres.

## Resolved after review

- `spec.md` and `design.md` updated for the two-argument
  `auth_vehicle_startable`, the absent `retryable` flag, and the
  service-worker wording.
- Standalone typecheck run, exit 0.
- `status.md` phases updated by `specclaw-verify update-status`.

## Follow-ups (not blocking)

1. **Offline reload test.** Add an e2e test that reloads `/driver` offline
   through the service worker, covering FR-19, NFR-3 and EC-3 end to end.
2. **Stronger e2e assertions.**
   - AC-13: also assert the label text ("Saved on phone" and "Synced").
   - AC-16: also fetch `/sw.js` and the icons.
3. **Real precache.** Build a cache list for `public/sw.js`, or get esbuild
   approved so Serwist can be used.
4. **Maintenance e2e under parallel workers.** `maintenance.spec.ts` times
   out with 3 workers on the dev server. Run e2e with `--workers=1` against
   the live project, or investigate the slowness.
5. **NFR-2 sizing.** The 48 px targets are not measured by any test.
6. **Merge order.** 003 and 004 must merge before this PR.
