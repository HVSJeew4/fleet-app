# Proposal: Driver trips with offline outbox

**Created:** 2026-12-15
**Status:** ✅ Approved
**Builds on:** 004-maintenance-records (branch stacked on it until 003 and 004 merge)

## Problem

Build plan step 4 (ARCHITECTURE §15) is the Driver PWA. Today a driver who logs
in sees a home screen with four disabled buttons. Nothing they need works yet:
they cannot start a trip, log a refuel or end a trip (BRD FR-TRP-01 … 07), and
they cannot use the app with poor signal on the highway. BRD §8 says forms must
work offline: "Driver forms can be filled with weak signal and sync when back
online."

Without trip logs, `vehicles.current_odometer_km` never moves. The odometer is
what drives service alerts (FR-TRP-05), so step 5 (the alert engine) has nothing
to work from until this lands.

The database side is largely in place since change 001:

- `trips`, `trip_checks` and `refuels` tables.
- Driver RLS: a driver can insert their own trips, checks and refuels, and can
  update only their own trip while it is open.
- One open trip per driver and per vehicle, enforced by unique indexes. This is
  BRD §11's "block starting a new trip until the last one is closed".
- `fn_guard_odometer`: a reading lower than the last one is flagged, not
  rejected (FR-TRP-06).
- On trip close: `fn_update_current_odometer`, the schedule recalc and the
  fuel-consumption anomaly check (FR-TRP-06).
- The vehicle status trigger sets the vehicle to `on_trip` while a trip is open.

What is missing is the driver's side: the screens, the offline outbox, and the
installable PWA shell.

Step 4 is too large for one change. This change covers trips. Issue reporting
(FR-BRK-01 … 05, plus the manager's issue workflow) comes next as **006**. Both
share the outbox built here.

## Proposed Solution

### Driver screens (`app/driver/*`, `features/trips`, `features/refuels`)

One task per screen, with 48 px targets, numeric keypads for readings and
dropdowns over typing (CLAUDE.md UI rules).

- **Home** shows the open trip or the last vehicle used, warnings for that
  vehicle (FR-ALR-08), and live action buttons. "Start trip" is enabled only
  when no trip is open. "Refuel" and "End trip" are enabled only while one is.
  "Report issue" stays disabled until 006.
- **Start trip**: pick a vehicle, then enter the start odometer, start fuel
  (litres) and the pre-trip check: tyres, lights, oil, brakes and warning
  lights, each OK or Not OK, with an optional comment on Not OK (FR-TRP-01).
  Before saving, the screen shows that vehicle's open alerts, for example "Oil
  change overdue" (FR-ALR-08).
- **Log refuel**: litres, cost, odometer and location text (FR-TRP-02).
- **End trip**: end odometer, end fuel and remarks (FR-TRP-03). The
  confirmation shows the distance driven (FR-TRP-04).
- **My history**: the driver's own trips, newest first, showing distance, fuel
  used and L/100 km (FR-TRP-04, FR-USR-04).
- **Outbox**: lists queued items with their sync state (Saved on phone /
  Sending / Synced / Not sent), with Retry. The strings already exist.

### Offline outbox (`offline/`)

ARCHITECTURE §8 and CLAUDE.md rule 7.

- Every driver form saves first to IndexedDB (Dexie). Each item gets a
  client-generated UUID and a timestamp.
- A sync worker replays queued items in order to the same server actions. It
  runs on app open, when the browser comes back online, and on Retry. There is
  no background sync, because iOS does not support it (ARCHITECTURE §17).
- Replays are idempotent. Each server action writes the row with the client
  UUID as its primary key. A replay that finds the row already present counts
  as success, not as an error.
- The order matters. A refuel or a trip end that depends on a trip still in
  the outbox waits behind it.
- While a trip start is queued, the screens show it as the open trip. The
  driver can then log a refuel and end the trip with no signal at all.

### PWA shell

A web app manifest plus a Serwist service worker. It caches the `/driver`
shell and the vehicle list, so the screens open without signal and the app can
be added to the home screen (ARCHITECTURE §8).

### Console

The trip log and fuel sections on the vehicle detail page already read these
tables. They now show:

- the pre-trip check result, with Not OK items highlighted;
- the existing odometer flag.

## Scope

**In:**
- Driver home, start trip with pre-trip check, log refuel, end trip, my
  history, outbox screen.
- The Dexie outbox and sync worker, with idempotent server actions keyed by
  client UUID.
- Serwist manifest and service worker for `/driver`.
- A migration only if needed. One may be needed for the idempotent trip-end
  replay, which must also be safe when the trip is already closed.
- pgTAP tests for anything new in the database, Vitest for the outbox and the
  schemas, and Playwright tests for:
  - online start → refuel → end;
  - offline start → refuel → end, then reconnect and sync;
  - a driver blocked from a second open trip.

**Out:**
- Issue reporting and the manager issue workflow (→ 006).
- Driver correction requests after a trip closes (ARCHITECTURE §8 "Conflicts").
  For the POC, a closed trip is final for the driver and the manager corrects it.
- Background sync, push notifications and GPS.
- Manager screens for creating trips. The manager corrects trips and does not
  invent them (0007 RLS comment).

## Impact

- **Files:**
  - new `offline/` (db, outbox, sync);
  - `app/driver/*` pages;
  - `features/trips` and `features/refuels` gain `schema.ts` and `actions.ts`;
  - `lib/strings.ts`;
  - `next.config`, the manifest and the service worker;
  - `tests/e2e/driver.spec.ts`.
- **Dependencies:** `dexie`, plus `serwist` / `@serwist/next`. Both are named
  in the approved stack (CLAUDE.md), but neither is installed. CLAUDE.md asks
  for approval before adding a dependency.
- **Data model:** no new tables are expected. There may be one migration for
  idempotent replay.
- **Complexity:** large. It is the first offline code in the app.
- **Risk:** medium. The offline sync is new ground. The database rules are
  already in place and tested.

## Open Questions

1. **Dependencies:** approve adding `dexie` and Serwist? Next 16 builds with
   Turbopack by default, so plan will confirm which Serwist package works with
   it. If none does cleanly, the fallback is a small hand-written service
   worker that caches the shell, with no new dependency.
2. **Vehicle choice at trip start:** BRD §14 leaves open whether drivers keep
   one truck. Proposal: the driver picks from vehicles that are `active` and
   have no open trip. Vehicles that are broken down, in maintenance or
   inactive are hidden.
3. **Not OK on the pre-trip check:** proposal is to record it and show it to
   the manager on the vehicle page, without blocking the trip and without an
   alert. Alerts come in step 5.
4. **Split:** is trips first (005) and issues next (006) the right order?

## Decisions (2026-12-15)

1. Dependencies approved: `dexie` and Serwist. Fall back to a hand-written
   service worker if Serwist does not work cleanly with Next 16 / Turbopack.
2. Trip start offers vehicles that are `active` and have no open trip.
3. A Not OK check item is recorded and highlighted for the manager. It does
   not block the trip.
4. Party panel skipped. Trips go first (005), issues next (006).
