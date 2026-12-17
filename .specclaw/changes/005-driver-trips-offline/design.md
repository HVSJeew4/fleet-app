# Design: Driver trips with offline outbox

**Change:** 005-driver-trips-offline
**Created:** 2026-12-15

## Technical Approach

The database already owns the trip rules. This change adds four things:

- One migration. It does two jobs: it lets a driver see what they need, and it
  closes two loose insert policies.
- Three idempotent server actions that return results instead of redirecting.
- A small outbox, made of a pure core plus a thin Dexie adapter.
- A single client "driver app" mounted at `/driver`. Moving between screens
  never needs the network.

## Migration 0016: decisions

**D1. Read functions for the driver, not wider RLS.**

A driver can read a vehicle only while they have an open trip on it
(`auth_driver_vehicle`). Widening `vehicles_driver_select` would expose every
column, including costs and VIN, to every driver. Instead there are two
narrow functions:

- `fn_driver_trip_options()`
- `fn_driver_trip_history(p_limit)`

Both are `security definer` with `search_path = public, pg_catalog`. The first
statement of each is a role self-check that raises 42501 unless
`auth_is_active() and auth_role() = 'driver'`. The 004 lesson applies here:
a security definer function bypasses RLS, so the self-check is the boundary.

Execute is revoked from public and anon and granted to authenticated.

The history function selects from `v_trip_metrics` joined to `vehicles`, and
filters `where driver_id = auth.uid()`.

**D2. Tighten two insert policies.**

Each policy is dropped and recreated in 0016. 0007 is never edited.

- `trips_driver_insert` keeps its current conditions and adds
  `auth_vehicle_startable(vehicle_id, id)`. That helper is a security definer SQL
  function: the vehicle is `active`, or a trip with this id by this driver on
  this vehicle already exists (a replay; the insert policy is checked before
  ON CONFLICT).

  The vehicle status trigger sets `on_trip` after the insert, so
  "no open trip" is covered by both the status check and the unique index.
- `refuels_driver_insert` keeps its 0007 conditions (an own, `open` trip)
  and adds `trips.vehicle_id = refuels.vehicle_id`.

  The `trips` subquery runs under the driver's RLS, and
  `trips_driver_select` lets them see their own trips. So no helper is needed.
- `trip_checks_driver_insert` already requires an open trip in 0007, so it is
  left unchanged.

**D3. One client app at `/driver`.**

Next client navigation fetches an RSC payload for every route, which fails
offline. So `/driver` is a single server page that loads the snapshot and
renders `<DriverApp snapshot={…}/>`. Inside it, a screen state variable
switches between Home, Start, Refuel, End, History and Outbox.

The screen is mirrored to `?s=` with `history.pushState`, so the phone's back
button works. Every screen keeps the one-task-per-screen rule. The service
worker only has to cover a cold start offline.

**D4. Outbox: a pure core with injected I/O.**

`offline/outbox-core.ts` holds `effectiveTrip()` and
`runSync(store, senders)`. `store` is an interface with these operations:

- list pending;
- update an item;
- get an item.

`senders` maps each `kind` to its server action.

`offline/db.ts` is the Dexie implementation of `store`. This keeps the Vitest
tests in a node environment with an in-memory store, so `fake-indexeddb` is not
needed as a dependency.

A module-level promise makes sure only one run happens at a time.

**D5. Idempotency without new SQL.**

- **Start:** `.upsert(trip, { onConflict: 'id', ignoreDuplicates: true })`,
  which is `ON CONFLICT DO NOTHING` and needs only the insert policy. Then the
  checks, with `onConflict: 'trip_id,item'`.

  A failure between those two calls is safe to replay. The second call simply
  completes on the next try.
- **Refuel:** the same pattern on `id`.
- **End:** `update … eq('id').eq('status','open').select('id')`. If 0 rows come
  back, `select status, driver_id` and treat "closed, own" as ok.

  The first closed version wins, which matches ARCHITECTURE §8 "Conflicts".

**D6. Error mapping.**

| Server response | Code returned | Retry? |
|---|---|---|
| 23505 on `trips_one_open_per_*` | `tripAlreadyOpen` | no |
| 42501 (RLS) on start | `vehicleUnavailable` | no |
| Trip read returns nothing on refuel | `tripClosed` | no |
| `authorizeRole` fails | `forbidden` | no |
| Zod failure | `invalid`, with field errors | no |
| Anything else | `unexpected` | no; the driver can press Retry |

A thrown `fetch` failure never comes back from the action, so the client
treats it as "offline". The item goes back to pending.

**D7. Serwist with Turbopack.**

- Use `@serwist/turbopack` 9.6 (peer `esbuild`). It serves the worker through
  a route handler and works with `next build` under Turbopack.
- The worker source is `app/sw.ts`, with:
  - precache entries;
  - `NetworkFirst` for navigations under `/driver`;
  - `StaleWhileRevalidate` for `/_next/static`.
- The worker is registered from `DriverApp`, in production only.
- If the Turbopack integration fails the build, fall back to a hand-written
  `public/sw.js` with the same two strategies. That is proposal decision 1, and
  it is recorded in status.md if used.

**D8. Snapshot.** `features/trips/driver-queries.ts` `driverSnapshot()`
returns:

- `openTrip`, with its vehicle registration and start odometer, read through
  RLS;
- `openTripWarnings`, from `alerts` through `alerts_driver_select`;
- `options` (FR-1);
- `history` (FR-5).

The client writes it to Dexie `snapshot` (a single row) on every online load.

**D9. Console check summary.** `tripCheckSummaries(tripIds)` in
`features/trips/queries.ts` runs one query:

```
trip_checks.select('trip_id,item,result').in('trip_id', ids).eq('result','not_ok')
```

Trips with checks but no Not OK rows still need "Checks OK", so the summary
also reads the existence of checks per trip. For that, the query selects all
check rows for the shown trips: at most 20 × 5 = 100 rows.

## File Changes Map

| File | Action | Notes |
|---|---|---|
| supabase/migrations/0016_driver_trips.sql | create | D1, D2 |
| supabase/tests/110_driver_trips.sql | create | AC-1 … AC-7. Closes driver1's seeded trip inside the transaction first. |
| lib/database.types.ts | regenerate | |
| lib/db.ts | edit | TripOptionRow, DriverHistoryRow aliases |
| lib/auth.ts | edit | `DRIVER_WRITE_ROLES = ['driver']` |
| lib/strings.ts | edit | driver.* screens, sync, errors |
| features/trips/schema.ts (+ .test.ts) | create | startTripSchema, endTripSchema, CHECK_ITEMS, ActionResult |
| features/refuels/schema.ts (+ .test.ts) | create | refuelSchema |
| features/trips/actions.ts (+ .test.ts) | create | startTrip, endTrip (D5, D6) |
| features/refuels/actions.ts (+ .test.ts) | create | logRefuel |
| features/trips/driver-queries.ts | create | driverSnapshot (D8) |
| features/trips/queries.ts | edit | tripCheckSummaries (D9) |
| features/trips/components/trips-section.tsx | edit | check summary column |
| offline/outbox-core.ts (+ .test.ts) | create | effectiveTrip, runSync, types (D4) |
| offline/db.ts | create | Dexie schema and store adapter |
| offline/use-outbox.ts | create | React hook: live query, enqueue, retry, remove, sync triggers |
| features/trips/components/driver/*.tsx | create | driver-app, home, start, refuel, end, history, outbox screens, sync-badge |
| app/driver/page.tsx | edit | server snapshot → DriverApp |
| app/driver/layout.tsx | edit | manifest link, sync badge slot |
| app/manifest.ts | create | FR-19 |
| app/sw.ts, route for the worker, next.config.ts | create/edit | D7 |
| public/icons/icon-192.png, icon-512.png | create | generated plain icons |
| vitest.config.ts | edit | include `offline/**/*.test.ts` |
| tests/e2e/driver.spec.ts | create | AC-12 … AC-16 |
| package.json | edit | dexie, @serwist/turbopack (+ esbuild peer if needed) |

## Key Decisions

- **No new RPC for writes.** Plain PostgREST writes under RLS, made idempotent
  by D5, keep the security boundary where it already is.
- **Strict FIFO with stop-on-failure.** A driver has at most one trip at a
  time, so nearly every queued item depends on the one before it. Parallel
  sync would only add ordering bugs.
- **Remove is allowed only for failed items.** It deletes from the phone only.
  Without it, one permanently refused item would block the queue for good.
- **Client timestamps.** `start_at`, `end_at` and `at` come from the phone when
  the form is saved, not from when it syncs. Otherwise an hour offline would
  shift the trip.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| `@serwist/turbopack` doesn't work with Next 16.5 | Medium | D7 fallback to a hand-written worker. The AC-17 build check catches it. |
| Server actions called from a background sync with a stale deployment id after a redeploy | Low | The call fails. The item stays pending or failed, and Retry after reload works. |
| E2E closes driver4's seeded trip on live data | Certain | Accepted and noted in spec. Nothing is deleted, and later runs are steady. |
| Policy recreate in 0016 misses a condition from 0007 | Low | Dry run of every suite before the live apply. 110 covers the old allowed paths too. |
| Offline e2e is flaky in dev mode | Medium | Use `context.setOffline` and only in-app state switches (D3). Never navigate while offline. |

## Grounding sources

- `docs/ARCHITECTURE.md` §8, which says: "Every driver form (start trip,
  check, refuel, issue, end trip) is saved first to an IndexedDB outbox with a
  client-generated UUID and timestamp." This grounds D4 and D5.
- §8 also says: "The UI always shows sync state: Saved on phone, Sending, or
  Synced. Failed items stay in the outbox with a retry button." This grounds
  FR-17.
- §8 on conflicts: "the server keeps the first closed version of a trip". This
  grounds the D5 end replay.
- §17 says: "Sync on app open and on reconnect, not in the background". This
  sets FR-10's triggers.
- `CLAUDE.md` rule 7: "Driver writes go through the offline outbox with a
  client UUID; server actions must upsert by that UUID (idempotent)." This
  grounds D5.
- `CLAUDE.md` rule 1: "Never edit applied migrations." That is why D2
  recreates the policies in 0016.
- `supabase/migrations/0007_rls.sql`: `auth_driver_vehicle` limits vehicle
  reads to an open trip. This is the reason for D1.
- `supabase/migrations/0002_core_tables.sql`: `trips_one_open_per_driver_uidx`
  and `trips_one_open_per_vehicle_uidx` back the D6 mapping.
- `docs/BRD.md` FR-ALR-08: "Drivers see warnings for their selected vehicle".
  This is why FR-1 carries `warnings`.
