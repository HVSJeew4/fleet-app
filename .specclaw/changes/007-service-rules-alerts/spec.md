# Spec: Service rules, the alert engine on a schedule, and the alerts inbox

**Change:** 007-service-rules-alerts
**Source:**

- proposal.md and its decisions;
- BRD FR-ALR-01 … 07;
- ARCHITECTURE §6.2 (matrix), §7 (rules) and §7.1 (scheduled jobs).

## Functional requirements

### Engine and schedule (database)

- **FR-1 — Scheduled sweeps.**
  - `pg_cron` is installed and one job, `fleet-hourly`, runs `fn_run_scheduled_jobs()` every hour.
  - The function converts `now()` to the `locale.timezone` setting (default Europe/Rome) and works as follows:
    - It runs `fn_nightly_alert_sweep()` when the local hour is 02. It also runs it when `jobs.nightly_last_run` is missing or more than 25 hours old, as a catch-up.
    - It runs `fn_weekly_stale_trip_sweep()` when the local day is Monday and the hour is 02. It also runs it when `jobs.weekly_last_run` is missing or more than 8 days old.
    - After each sweep it records the run time in `settings` (`jobs.nightly_last_run` / `jobs.weekly_last_run`, ISO timestamp strings).
- **FR-2 — Rules that no longer apply are cleared.** When `recalc_service_status(v)` runs, every `service_status` row of `v` whose rule is no longer the one that applies has its open `service_due` alert cleared and the row removed. This covers three cases:
  - the rule was deactivated;
  - a vehicle-level rule overrides it;
  - its vehicle type no longer matches.
- **FR-3 — Rule edits recompute at once.**
  - Inserting, updating or deleting a `service_rules` row recomputes every non-inactive vehicle the rule covered before or covers after the change.
  - A deleted rule's alerts are cleared before its status rows cascade away.
- **FR-4 — Threshold edits recompute at once.** Inserting or updating a `settings` row whose key starts with `alert.` runs `fn_nightly_alert_sweep()`. A `jobs.*` write does not.
- **FR-5 — Stale-trip alerts clear.** When a trip moves to `closed`, its open `open_trip_stale` alert is cleared.
- **FR-6 — Acknowledge through one function.**
  - `fn_acknowledge_alerts(p_ids uuid[]) returns integer` is security definer and requires an active owner, fleet_manager or editor (42501 otherwise).
  - It sets `acknowledged_by = auth.uid()` and `acknowledged_at = now()` on the listed alerts that are open and not yet acknowledged, and returns the count.
  - The direct update policies `alerts_owner_ack`, `alerts_fm_ack` and `alerts_editor_ack` are dropped, so no client can update `alerts` directly.
  - No client (anon or authenticated) can execute the alert-writing functions `fn_raise_alert`, `fn_clear_alerts_for_source`, `fn_sync_document_alerts`, `recalc_service_status`, `fn_nightly_alert_sweep` or `fn_weekly_stale_trip_sweep` (migration 0019, added at verify).
- **FR-7 — Escalation re-raises (unchanged, now tested).** An acknowledged alert whose level rises is un-acknowledged by `fn_raise_alert` (existing EC-09).

### Console

- **FR-8 — Alerts inbox `/app/alerts`** (owner, fleet_manager, editor).
  - Lists open alerts, worst level first and then newest.
  - Columns: level badge, type, title and message, vehicle registration (linked), raised time, and acknowledged by / at.
  - Filters in the URL: `type`, `level`, `vehicle`, `ack` (`open` = unacknowledged, default, | `all`).
  - Page size 50 with a total count, and Previous / Next links (`page` in the URL).
- **FR-9 — Acknowledge from the inbox.**
  - A checkbox per row, a select-all checkbox, and an "Acknowledge selected" button.
  - A per-row "Acknowledge" button.
  - The page refreshes, and with the default filter the acknowledged rows disappear.
- **FR-10 — Source links.** Each row links to where the problem is fixed:
  - `issues` → `/app/issues/{id}`;
  - `parts` → `/app/parts/{id}`;
  - everything else → `/app/vehicles/{vehicle_id}`.
- **FR-11 — Last checked.** The inbox header shows the time of `jobs.nightly_last_run` in Europe/Rome, or "Not checked yet" when it is absent.
- **FR-12 — Header bell.**
  - The bell is enabled and links to `/app/alerts`.
  - It shows the count of open, unacknowledged alerts (hidden at 0, "99+" above 99).
  - The badge is red (destructive) when any of those is `overdue` or `expired`, and amber otherwise.
- **FR-13 — Vehicle Services section.**
  - Lists the vehicle's `service_status` rows with: service type, interval (km / months), last done (date, km), next due (date, km), and level badge.
  - Worst level first. An empty state is shown when no rule applies.
- **FR-14 — Acknowledge on the vehicle page.** The existing Alerts section gets a per-row Acknowledge button for unacknowledged alerts.
- **FR-15 — Settings `/app/settings`** (owner reads; fleet_manager reads and writes; editor and driver are denied).
  - **Service rules:** a table of every rule (scope, service type, km, months, active), with Add and Edit.
  - **Thresholds:** `alert.upcoming_km`, `alert.upcoming_days` and `alert.document_upcoming_days` as an editable form. `alert.stale_trip_days`, `alert.fuel_anomaly_pct` and `alert.fuel_anomaly_window_days` are also editable.
  - The owner sees all of it read-only, with no buttons.
- **FR-16 — Rule form.** One Zod schema (`features/service-rules/schema.ts`) is used by the form and the action.
  - The scope is either a vehicle type (select from existing types) or one vehicle (select).
  - `service_type` is a required slug (`^[a-z][a-z0-9_]{1,59}$`, normalised from the label input). It is suggested from the existing types.
  - `interval_km` is an integer from 1 to 2,000,000, or empty. `interval_months` is an integer from 1 to 120, or empty. At least one is required.
  - `is_active` is a checkbox.
  - A duplicate (scope, service type) returns a field error on service type (from DB 23505).
  - The rule is deactivated, never deleted, from the UI.
- **FR-17 — Threshold form.** One Zod schema (`features/settings/schema.ts`). Each value is a positive integer within a sensible bound:
  - km ≤ 100,000;
  - days ≤ 365;
  - pct ≤ 500.
  - Saved through a server action that upserts the six keys.
- **FR-18 — Nav.** Alerts and Settings are marked built. "Coming soon" disappears for them.

## Non-functional

- **NFR-1.** Every business rule is enforced in Postgres (CLAUDE.md rule 3). The UI computes no levels.
- **NFR-2.** All text lives in `lib/strings.ts`.
- **NFR-3.** Status colours: green for ok, amber for upcoming/due, red for overdue/expired.
- **NFR-4.** All checks pass:
  - lint, typecheck, Vitest;
  - `npm run db:test` with every suite;
  - build;
  - Playwright on a production build with one worker.
- **NFR-5.** No new npm dependency. The service role key is never used.
- **NFR-6.** The live apply needs the user's go-ahead, with a before-snapshot that must succeed (chained with `&&`).

## Acceptance criteria

| AC | Criterion | Evidence |
|---|---|---|
| AC-1 | `fn_run_scheduled_jobs('<Rome 02:xx>')` runs the nightly sweep and stamps `jobs.nightly_last_run`. At Rome 14:00 with a fresh stamp it does nothing. With a stamp 30 h old it catches up. | pgTAP 130 |
| AC-2 | The weekly sweep runs on Monday 02 Rome, or when the stamp is older than 8 days. It does not run on Tuesday with a fresh stamp. | pgTAP 130 |
| AC-3 | `cron.job` holds exactly one `fleet-hourly` job with schedule `0 * * * *`. | post-apply check (live) |
| AC-4 | Deactivating a type rule clears its open service alerts and status rows for every vehicle of that type. Reactivating it recreates them. | pgTAP 130 |
| AC-5 | Adding a vehicle-level rule for a service type clears the overridden type rule's alert and status row on that vehicle only. | pgTAP 130 |
| AC-6 | Changing `alert.upcoming_km` re-levels service status without any other write. A `jobs.*` write does not run the sweep. | pgTAP 130 |
| AC-7 | Closing a trip with an open `open_trip_stale` alert clears it. | pgTAP 130 |
| AC-8 | Owner, FM and editor can acknowledge via `fn_acknowledge_alerts`. The driver and anon get 42501. A direct `update alerts set level=…` by an editor changes 0 rows. | pgTAP 130 |
| AC-9 | Acknowledging an alert already acknowledged or cleared changes nothing and is not counted. An acknowledged alert that escalates is un-acknowledged. | pgTAP 130 |
| AC-10 | All earlier suites (010–120) still pass with 0018 applied. | `npm run db:test` |
| AC-11 | Schemas: the rule schema rejects no intervals, a bad slug, km out of range, and both or neither scope. The threshold schema rejects zero, negatives and values over the bounds. Alert filter parsing defaults to `ack=open`. | Vitest |
| AC-12 | E2E: the FM opens `/app/alerts` from the bell, and the bell shows the default inbox total (or "99+" above 99). The FM pages past 50, filters by level and acknowledges one alert, which leaves the default list, and the default total drops by one. | Playwright |
| AC-13 | E2E: the FM creates a vehicle-level rule in Settings and sees it on that vehicle's Services section with a level badge. The FM then deactivates it, and it is gone from the section. | Playwright |
| AC-14 | E2E: the FM changes a threshold and sees it saved after a reload. The owner sees Settings read-only, with no save or add buttons. The editor is sent away from `/app/settings`. | Playwright |
| AC-15 | E2E: the vehicle page shows a Services section with rows and badges, and an Alerts row can be acknowledged there. | Playwright |
| AC-16 | Live: after the apply, `jobs.nightly_last_run` is set, the open alert count is reported before and after, and no `alerts` row was deleted (count of all rows is non-decreasing). | before/after snapshot |

## Edge cases

- **EC-1.** A rule with only a km interval or only a months interval behaves as today (existing EC-04).
- **EC-2.** Deactivating a vehicle-level override makes the type rule apply again on the next recalc. The trigger triggers that recalc.
- **EC-3.** A malformed threshold value (non-integer JSON) falls back to the default (existing `fn_setting_int`). The form never writes one.
- **EC-4.** pg_cron fires twice in the same hour (a manual run): the nightly sweep is idempotent (`fn_raise_alert` upgrades in place). The stamp is simply refreshed.
- **EC-5.** An inactive vehicle is never swept. Its alerts stay as they were (unchanged behaviour).
- **EC-6.** Acknowledging an empty array returns 0.
- **EC-7.** A changed `locale.timezone` is honoured on the next hourly run. A malformed one falls back to Europe/Rome.
- **EC-8.** A threshold save under the owner role is refused by RLS. The action maps this to the `forbidden` code, and the UI never offers it.

## Amendments at verify (2026-12-15)

- **FR-6** gained the function-execute clause. The verifier found these functions were reachable through the API (pre-existing since 0004/0010), which left defect 3 open by another route. Fixed in 0019.
- **FR-8 / AC-12.** Paging was missing and is added. With about 250 open alerts the bell shows "99+", so a drop of one is not visible on it. AC-12 now asserts that the bell matches the default total, and that the total drops.
