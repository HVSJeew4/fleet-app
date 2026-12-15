# Status: Driver trips with offline outbox

**Change:** 005-driver-trips-offline
**Started:** 2026-12-15
**Last Updated:** 2026-12-15

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Proposal | ✅ Approved |  |
| Spec | ✅ Done |  |
| Design | ✅ Done |  |
| Tasks | ✅ Done |  |
| Build | 🔨 In_progress |  |
| Verify | ✅ Passed | PASS |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0



## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|


## Issues



**T3 (2026-12-15):** 0016 applied live. Before/after snapshots identical (trips 1456, open 4, refuels 2906, checks 7280, active 40, on_trip 4, other policies md5 190c55ac…); new functions 0 → 3. Live db:test 203/203. Types regenerated.

**T6 (2026-12-15):** D7 fallback used — @serwist/turbopack 9.6 hard-requires esbuild (not approved), so serwist/@serwist/turbopack were uninstalled and a hand-written public/sw.js ships instead (network-first /driver navigations, stale-while-revalidate /_next/static). Build passes; manifest, sw.js and icons served 200. Follow-ups for T7: move the manifest name into lib/strings.ts; clear the driver page cache on sign-out (shared phones).

**T4/T5 (2026-12-15):** ActionResult has no retryable flag (every refusal is final; network errors throw). Store lists unsynced items incl. failed so a failed head blocks the queue (strict FIFO); a stuck 'sending' head is resent (idempotent). effectiveTrip counts items in any state until the snapshot catches up. Extra mappings: 42501 on checks → tripClosed, on end → notFound. Vitest 279/279.

**T7 (2026-12-15):** single client DriverApp with six screens and the sync badge; sign-out clears the page cache and snapshot but keeps the outbox. Fix found in review: outbox items carry ownerId (the snapshot's driverId) and only that driver's session lists or sends them — the actions take driver_id from the session, so a shared phone would otherwise file one driver's queue under the next driver.

**T8 (2026-12-15):** driver.spec.ts 3/3 on the driver project (online journey with brakes Not OK seen by the FM, offline journey syncing 3 items on reconnect, manifest). Full gate: lint 0, tsc 0, vitest 279/279, db:test 203/203, build ok, e2e 47 passed / 11 skipped / 2 failed — both failures were 60 s page-load timeouts in maintenance.spec under 3 parallel workers on the dev server; re-run with --workers=1 passed 3/3. The timed-out runs left two E2E maintenance records (1ceae5e0…, 93cb3696…) on E2E- parts; removal awaits the user's decision.

**Cleanup (2026-12-15, user approved):** the two leftover E2E maintenance records were deleted; reversal movements returned both E2E parts to 10.

**PR:** pending — open via https://github.com/HVSJeew4/fleet-app/compare/specclaw/004-maintenance-records...specclaw/005-driver-trips-offline?expand=1 (stacked on 004)
