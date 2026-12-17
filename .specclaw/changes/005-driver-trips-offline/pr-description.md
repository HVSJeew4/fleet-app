# 005: Driver trips with offline outbox

> **Stacked on #004** (`specclaw/004-maintenance-records`, itself stacked on
> #003). Review it against that branch. Once 003 and 004 merge, this PR will be
> re-pointed at `main`.

## What it does

This is build plan step 4, the trips half.

A driver can now use the phone app with or without signal to:

- start a trip with the pre-trip check;
- log refuels;
- end the trip;
- see their own history.

BRD FR-TRP-01 … 05, FR-ALR-08, FR-USR-04 and §8 "Offline". Issue reporting is
the next change, 006.

**The driver app (`/driver`)** is a single client app with these screens:
Home, Start trip, Log refuel, End trip, My history and Outbox. A sync badge is
always visible. Moving between screens never needs the network.

- **Start trip** offers only vehicles that are active and have no open trip.
  It shows that vehicle's open warnings before the driver saves, for example
  "Oil change overdue".
- **Pre-trip check:** five items, each OK or Not OK. A Not OK item is recorded
  and does not block the trip. The Fleet Manager sees "n Not OK" in red on the
  vehicle page's trips section.

**Offline outbox (`offline/`)**

- Every form is saved first to IndexedDB (Dexie) with a client UUID. Items
  sync one at a time, oldest first, on app open, on reconnect, after a save and
  on Retry.
- A refused item stops the queue until the driver retries or removes it.
- The server actions are idempotent by that UUID, so a request whose response
  was lost replays as a no-op.
- Each item is tagged with the driver who saved it. On a shared phone, the
  next driver never sends someone else's queue.
- Sign-out clears the cached page and the snapshot, but keeps unsent items.

**PWA:** the app manifest and icons, plus a hand-written service worker
(`public/sw.js`). It loads `/driver` pages network-first with a cached copy as
fallback, and caches static assets as they are loaded.

## Database: migration 0016 (applied live)

- `fn_driver_trip_options()` and `fn_driver_trip_history(p_limit)` are narrow
  security-definer reads, for drivers only. Drivers can read a vehicle only
  during their own open trip, so without these they could not see what to pick
  or their past trips.
- `trips_driver_insert` now also requires a startable vehicle, using
  `auth_vehicle_startable(vehicle_id, trip_id)`. The second argument lets a
  replay of the driver's own already-synced start through, because Postgres
  checks the insert policy before ON CONFLICT.
- `refuels_driver_insert` now also requires the refuel's vehicle to be the
  trip's vehicle. Before this, a driver could file a refuel against any
  vehicle.
- No data was written. The before and after live snapshots are identical.
- `040_rls_trips_issues.sql` now tests the one-open-trip index on an idle
  vehicle. A busy vehicle is now refused earlier by RLS.

## Dependencies

- Added `dexie` (approved).
- Serwist was approved, but its Turbopack plugin requires esbuild, which is
  not approved. The design's fallback, a hand-written service worker, ships
  instead.

## Verification (`verify-report.md`: PASS, 17 of 17 criteria)

| Gate | Result |
|---|---|
| lint, typecheck | clean |
| Vitest | 279/279 |
| pgTAP (live) | 203/203 (includes 110_driver_trips, 33 assertions) |
| Playwright | 49 passed, 0 failed (serial). The driver journeys run on the Pixel 7 project: online 450 km / 200 L, giving 44.44 L/100 km; and offline start → refuel → end, with 3 items syncing on reconnect. |
| next build | OK |

## Follow-ups

- Add an e2e test that reloads `/driver` offline through the service worker.
- The service worker caches files on the first online visit. A true precache
  needs a build step or esbuild.
- `maintenance.spec.ts` (004) times out under 3 parallel workers on the dev
  server. Run e2e with `--workers=1` against the live project.
- The e2e tests close Demo Driver D's seeded open trip and add closed trips on
  live data. Nothing is deleted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
