# Spec: Driver trips with offline outbox

**Change:** 005-driver-trips-offline
**Created:** 2026-12-15
**Proposal:** proposal.md (approved 2026-12-15, decisions 1–4)

## Overview

This change lets a driver start a trip with a pre-trip check, log refuels, end
the trip and see their own history. Every write first goes to an outbox on the
phone, which syncs when there is signal. BRD sources: FR-TRP-01 … 05, FR-ALR-08,
FR-USR-04 and §8 "Offline". The vehicle, odometer, schedule and fuel-anomaly
rules already run in Postgres (changes 001 and 002) and are not repeated here.

## Requirements

### Functional Requirements

**Database (migration 0016)**

- **FR-1 Trip start options.** `fn_driver_trip_options()` is a security definer
  function.
  - It returns one row per vehicle that is `active` and has no open trip. Each
    row has: `vehicle_id`, `registration_no`, `make`, `model`,
    `current_odometer_km`, `tank_capacity_l` and `warnings`.
  - `warnings` is a jsonb array of `{level, title}` built from the vehicle's
    alerts. It includes only alerts where `cleared_at is null` and the level is
    upcoming, due, overdue or expired. The worst level comes first, and the
    array holds at most 5 entries (FR-ALR-08).
  - Only an active driver can call it. Any other caller gets 42501.
  - It is needed because drivers can read a vehicle only while they have an
    open trip on it (`auth_driver_vehicle`, 0007).
- **FR-2 Startable vehicles only.** `trips_driver_insert` is replaced. It also
  requires the vehicle to be `active`, checked through a new security definer
  helper `auth_vehicle_startable(vehicle_id, trip_id)` (decision 2). The second
  argument lets a replay of the driver's own already-synced start through:
  Postgres checks an insert policy before ON CONFLICT, and by then the vehicle
  is `on_trip`. The existing unique
  indexes still enforce "one open trip per driver and per vehicle".
- **FR-3 Refuels follow their trip.** `refuels_driver_insert` is replaced. It
  keeps the 0007 conditions (the trip is the driver's own and still `open`)
  and adds `trips.vehicle_id = refuels.vehicle_id`. Today a driver could file
  a refuel against any vehicle id.
- **FR-4 Checks follow an open trip.** No change is needed:
  `trip_checks_driver_insert` already requires an own, `open` trip (0007).
  AC-5 pins that behaviour as a regression test.
- **FR-5 Driver history.** `fn_driver_trip_history(p_limit int default 20)` is
  a security definer function.
  - It returns the caller's own trips, newest first, at most
    `least(p_limit, 100)` of them.
  - Each row has `trip_id`, `registration_no`, `start_at`, `end_at`, `status`,
    `distance_km`, `litres_refuelled` and `litres_per_100km`.
  - The figures come from `v_trip_metrics`, so no calculation is duplicated.
  - Only an active driver can call it. Any other caller gets 42501.
  - It is needed because closed-trip vehicles are hidden from drivers by RLS.

**Server actions (idempotent by client UUID — CLAUDE.md rule 7)**

- **FR-6 `startTrip`**
  - Order of checks: the driver role, then Zod, then the writes.
  - The trip is written with the client `id` and the client `start_at`, using
    an insert that ignores a row with the same id that already exists.
  - Then the five checks are written, again ignoring duplicates on
    `(trip_id, item)`.
  - A replay of an item that has already synced returns `ok`.
  - Errors:
    - a violation of the open-trip unique index returns `tripAlreadyOpen`;
    - an RLS refusal (42501) returns `vehicleUnavailable`.
- **FR-7 `logRefuel`**
  - The driver role first, then Zod.
  - The action reads the trip's `vehicle_id` under the driver's session and
    never takes it from the client.
  - The insert by client `id` ignores duplicates.
  - If the trip is missing, closed or someone else's, it returns `tripClosed`.
- **FR-8 `endTrip`**
  - The driver role first, then Zod.
  - It updates the trip by id where `status = 'open'`, setting `end_at`,
    `end_odometer_km`, `end_fuel_level`, `remarks` and `status = 'closed'`.
  - If no row was updated, it re-reads the trip:
    - closed and the driver's own: `ok` (a replay);
    - otherwise: `notFound`.
  - Every action returns a result `{ ok: true }` or `{ ok: false, code }`
    (every refusal is final, so there is no `retryable` flag); none of them
    redirects. A thrown
    network error is the client's signal that it is offline.

**Offline outbox (`offline/`)**

- **FR-9 Outbox store.** Dexie database `fleet-driver`, with these tables:
  - `outbox`: `id` (client UUID), `kind` (`start` | `refuel` | `end`),
    `tripId`, `payload`, `createdAt`, `state`
    (`pending` | `sending` | `failed` | `synced`), `error`, `attempts`;
  - `snapshot`: the last driver snapshot received from the server.

  Synced items older than 7 days are pruned when the app opens.
- **FR-10 Sync.**
  - `runSync()` sends pending items one at a time, oldest first.
  - On `ok` the item is marked `synced`.
  - When the server refuses (`ok: false`), the item is marked `failed` and the
    run stops. Later items stay `pending`, because they may depend on it.
  - On a network error the item goes back to `pending` with `attempts + 1`,
    and the run stops.
  - Only one run happens at a time.
  - A run is triggered by: app open, the browser `online` event, saving a new
    item, and Retry.
  - Retry sets the failed item back to `pending`. Remove deletes a failed item
    from the phone, after a confirm.
- **FR-11 Effective state.** `effectiveTrip(snapshot, outbox)` is a pure
  function. It returns the trip the screens should treat as open:
  - the server's open trip, unless an `end` for it is queued;
  - otherwise the newest queued `start` that has no queued `end`;
  - otherwise none.

  The driver can therefore start, refuel and end a trip with no signal.

**Driver screens (`/driver`, one client app — design D3)**

- **FR-12 Home.**
  - **Vehicle card:** the effective open trip, with its registration, start
    time and start odometer. If there is no open trip, the card says so.
  - **Warnings** for that vehicle: open alerts from the snapshot, coloured
    amber for upcoming or due and red for overdue or expired.
  - **Buttons:**
    - Start trip is enabled only with no open trip.
    - Log refuel and End trip are enabled only with an open trip.
    - Report issue stays disabled until 006.
  - **Links** to My history and to the Outbox.
- **FR-13 Start trip.** A vehicle dropdown fed by FR-1 options. The selected
  vehicle's warnings show before saving. Then:
  - start odometer: integer ≥ 0, numeric keypad, prefilled with the current
    odometer;
  - start fuel in litres: ≥ 0 and ≤ tank capacity;
  - five check items, each a large OK / Not OK toggle and each required;
  - a comment of at most 500 characters, shown only for Not OK.
- **FR-14 Log refuel.**
  - litres: > 0 and ≤ 2000;
  - cost in EUR: ≥ 0, optional;
  - odometer: integer ≥ 0;
  - location text: optional, at most 120 characters.
- **FR-15 End trip.**
  - end odometer: integer ≥ 0;
  - end fuel in litres: ≥ 0;
  - remarks: optional, at most 1000 characters.
  - The confirmation shows the distance (end − start). If the end reading is
    below the start, a warning shows, but saving is allowed. The database flags
    it, per FR-TRP-06 and `fn_guard_odometer`.
- **FR-16 My history.** The last 20 trips from FR-5: date, registration,
  distance (km), litres and L/100 km. If a value is null, show "—".
- **FR-17 Outbox screen and sync badge.**
  - The outbox screen lists the outbox items with their state label: Saved on
    phone, Sending…, Synced or Not sent, plus the error. Failed items have
    Retry and Remove.
  - The driver header always shows a sync badge: the count of unsent items, or
    "Synced".
- **FR-18 Snapshot.**
  - The `/driver` server page loads the driver snapshot (open trip with its
    warnings, the FR-1 options, the FR-5 history) and passes it to the client
    app.
  - The client stores the snapshot in Dexie.
  - If the page is opened from the service worker cache while offline, the
    stored snapshot is used.

**PWA**

- **FR-19 Installable.**
  - `app/manifest.ts`: name "Fleet Driver", `start_url` `/driver`, `display`
    standalone, and 192 px and 512 px icons.
  - A service worker caches `/driver` navigations network-first, falling back
    to the cache, and `/_next/static` assets as they are loaded. Built: the
    hand-written `public/sw.js` fallback (design D7), so assets are cached on
    the first online visit rather than precached from a build manifest.
  - The worker is registered only on `/driver`, and only in production builds.

**Console**

- **FR-20 Check result on the vehicle page.**
  - The trips section shows each trip's check summary: "Checks OK", or
    "n Not OK" in the red status colour, listing the items in a tooltip or
    title.
  - It is read from `trip_checks` with one `.in()` query for the trips shown.
  - It shows "—" when a trip has no checks.

### Non-Functional Requirements

- **NFR-1** No service-role key. Every write runs under the driver's session,
  so RLS decides.
- **NFR-2** Driver targets are at least 48 px. Readings use
  `inputMode="numeric"` or `"decimal"`. Every string lives in `lib/strings.ts`.
- **NFR-3** A full start → refuel → end with the network off takes no server
  round trip, and nothing is lost after a reload.
- **NFR-4** No `any`. Types are regenerated after 0016.
- **NFR-5** 0016 changes no data and is reversible. To reverse it: drop the
  three functions, then recreate the two old policies. The header gives the
  SQL.

## Acceptance Criteria

**pgTAP (`supabase/tests/110_driver_trips.sql`)**

- [ ] **AC-1** As driver1 with no open trip, `fn_driver_trip_options()` returns
  exactly the active vehicles with no open trip. The test compares it with a
  count from `vehicles`/`trips`. No row is broken down, in maintenance,
  inactive or on a trip.
- [ ] **AC-2** `fn_driver_trip_options()` and `fn_driver_trip_history()` as
  the fleet manager, as the owner, and as anon raise 42501.
- [ ] **AC-3**
  - A driver inserting a trip on a `broken_down` vehicle → 42501.
  - On an `active` vehicle → 1 row, and that vehicle's status becomes
    `on_trip`.
- [ ] **AC-4**
  - A refuel whose `vehicle_id` is not the trip's vehicle → 42501.
  - A refuel on a closed trip → 42501.
  - A matching refuel on the open trip → 1 row.
- [ ] **AC-5** A `trip_checks` insert on a closed trip → 42501.
- [ ] **AC-6** Replaying a trip insert with the same id and `on conflict (id)
  do nothing` adds 0 rows and leaves `start_odometer_km` unchanged.
- [ ] **AC-7** `fn_driver_trip_history(5)` as driver1 returns 5 rows. All are
  driver1's, newest first, and each carries a `registration_no`.

**Vitest**

- [ ] **AC-8** `effectiveTrip`:
  - server open, no queue → server trip;
  - server open with an `end` queued → none;
  - no server trip with a `start` queued → the queued trip;
  - a `start` and an `end` both queued → none.
- [ ] **AC-9** `runSync` with three pending items, where the server refuses
  the second → item 1 `synced`, item 2 `failed`, item 3 `pending`. A network
  error on item 1 → item 1 `pending` with `attempts = 1`, and items 2 and 3
  untouched.
- [ ] **AC-10** Actions:
  - non-driver → `forbidden`;
  - invalid payload → field errors;
  - `startTrip` uses ignore-duplicates on `id`;
  - `endTrip` with 0 rows updated on the driver's own closed trip → `ok`;
  - `logRefuel` takes `vehicle_id` from the trip read, not from the payload.
- [ ] **AC-11** Schemas: start fuel above tank capacity is refused, litres of
  0 are refused, and a check comment over 500 characters is refused.

**Playwright (`tests/e2e/driver.spec.ts`, driver4)**

- [ ] **AC-12 Online journey.**
  1. If driver4 has an open trip, end it first.
  2. Start a trip on the first offered vehicle, with odometer = current and
     all checks OK.
  3. Refuel 200 L at current + 200.
  4. End at current + 450.
  5. The top row of My history shows 450 km, 200 L and 44.44 L/100 km.
- [ ] **AC-13 Offline journey.**
  1. With the page loaded, `context.setOffline(true)`.
  2. Start, refuel and end. The outbox shows 3 items as "Saved on phone", and
     Home shows the trip open after the start and closed after the end.
  3. `setOffline(false)`. Within 15 s all 3 items show "Synced", and My
     history shows the trip.
- [ ] **AC-14 Button states.** With an open trip, Start trip is disabled.
  Without one, Log refuel and End trip are disabled.
- [ ] **AC-15 Not OK check.** A trip started with brakes Not OK shows "1 Not
  OK" in the trips section of that vehicle's page for the fleet manager.
- [ ] **AC-16 Manifest.** `/manifest.webmanifest` returns 200, with
  `start_url` `/driver` and `display` `standalone`. `/driver` links it.

**Gate**

- [ ] **AC-17** These all pass:
  - `npm run lint`, `npm run typecheck` and `npm test`;
  - `npm run db:test`, including 110;
  - `npm run test:e2e`;
  - `npm run build`, which emits the service worker.

## Edge Cases

- **EC-1** A queued start fails on sync because the vehicle was taken. The
  item is `failed` with `vehicleUnavailable`, and the queued refuel and end
  wait behind it. The driver can remove the failed items and start again.
- **EC-2** A double tap on Save does not create two items. The form disables
  itself while saving, and every item has its own UUID.
- **EC-3** The app is reloaded offline in the middle of a journey. The outbox
  and the snapshot are read back from Dexie, so the effective trip is the same.
- **EC-4** A request reaches the server but the response is lost. On replay,
  the insert ignores the duplicate and the update re-reads the trip, so the
  result is `ok`.
- **EC-5** A session expires while offline. Sync gets `forbidden`, the item is
  marked `failed` with "Sign in again", and nothing is lost.
- **EC-6** The end reading is lower than the start: the screen warns, saving
  still goes through, and the database flags it (FR-TRP-06).

## Dependencies

- `dexie` and `@serwist/turbopack` (or `@serwist/next` if webpack is needed),
  approved in proposal decision 1.
- 003 and 004 are not yet merged, so this branch is stacked on 004.

## Notes

- The seed leaves each demo driver with one open trip. The e2e tests use
  driver4 and end that open trip first (AC-12), so the run can repeat on live
  data. This closes one seeded trip, and nothing is deleted.
- Issue reporting (FR-BRK-01 … 05) is change 006.
