# Proposal: Service rules, the alert engine on a schedule, and the alerts inbox

**Change:** 007-service-rules-alerts
**Build plan:** ARCHITECTURE.md §15 step 5, "Service rules, alert engine and pg_cron jobs, alerts inbox."
**BRD:** FR-ALR-01 … FR-ALR-07 (FR-ALR-08, driver warnings, shipped in 005)
**Date:** 2026-12-15

## Problem

Most of the alert engine was written in change 001 and has been waiting for a scheduler since:

- `recalc_service_status`, `fn_alert_level`, `fn_document_level`, `fn_raise_alert` and `fn_clear_alerts_for_source`;
- `fn_nightly_alert_sweep` and `fn_weekly_stale_trip_sweep`.

Nothing runs those sweeps. The live project has `pg_cron` 1.6.4 **available but not installed**. Time-based levels therefore froze when the seed ran: a service that falls due by date, or a document that expires, does not change level until someone happens to write to that vehicle. The 245 open alerts on the live project reflect the day of the seed, not today.

The people who should act on alerts have nowhere to see them:

- `/app/alerts` and `/app/settings` are "coming soon" stubs.
- The header bell is disabled.
- The vehicle page has no Services tab (ARCHITECTURE §9 lists one).
- No one can acknowledge an alert, although FR-ALR-07 requires it.
- The Fleet Manager cannot add or change a service rule (FR-ALR-01) or a threshold (FR-ALR-04). Both exist only as seed rows.

The survey also found four defects in the engine:

1. **Rules that stop applying keep alerting.** If a rule is deactivated, or a vehicle-level rule overrides a type-level one, `recalc_service_status` skips the old rule. But it leaves that rule's `service_status` row and its open alert in place. Once rules can be edited in the UI, this becomes a visible bug.
2. **Stale-trip alerts never clear.** `open_trip_stale` is raised by the weekly sweep. Nothing clears it when the trip is closed.
3. **The acknowledge policies are wider than their comment says.** In 0007 the comment says the `alerts_*_ack` policies "forbid changing anything but the acknowledgement columns". Their `with check` only tests `acknowledged_by = auth.uid()`. As a result, an editor can directly update `level`, `title` or `cleared_at` on any alert.
4. **Rule and threshold changes do nothing until the next write.** Changing a rule or a threshold does not recompute anything until something else touches the vehicle.

## Proposed solution

### Database (one migration, 0018)

- **Install `pg_cron` and schedule the sweeps.**
  - The nightly sweep runs at 02:00 Europe/Rome (ARCHITECTURE §7.1).
  - The weekly stale-trip sweep runs once a week.
  - Each run records the time it finished in `settings` (`jobs.nightly_last_run`, `jobs.weekly_last_run`), so the inbox can show "last checked". This avoids adding a table.
- **Clear what no longer applies (fixes defect 1).** `recalc_service_status` clears alerts for, and removes the derived `service_status` rows of, rules that no longer apply to the vehicle. These rows are derived state that recalc owns, not user data.
- **Recompute when rules change (fixes defect 4).** A statement-level trigger on `service_rules` recomputes the affected vehicles. An update to an `alert.*` threshold in `settings` re-runs the sweep (50 trucks, well under a second).
- **Clear stale-trip alerts (fixes defect 2).** Closing a trip clears its `open_trip_stale` alert.
- **Acknowledge through one function (fixes defect 3).**
  - `fn_acknowledge_alerts(ids uuid[])` is security definer, checks the caller's role itself, and changes only the acknowledgement columns.
  - The three direct `alerts_*_ack` update policies are dropped.
  - Nothing in the app writes `alerts` directly today, so no caller breaks.
- **Tests.** A pgTAP suite `130_alerts_engine.sql` covers the above, and `050`-style RLS assertions cover the acknowledge function.

### Console

- **`/app/alerts` (alerts inbox).**
  - A dense table of open alerts, worst first.
  - Filters: type, level, vehicle and acknowledged/unacknowledged.
  - Acknowledge one alert or several selected ones.
  - Links to the source: the vehicle, the issue, or the part.
  - "Last checked" time from the nightly job.
  - Owner, Fleet Manager and Editor (matrix §6.2: all three read and acknowledge).
- **Header bell.**
  - A count of open, unacknowledged alerts, linking to the inbox.
  - Red when any are overdue or expired, amber otherwise.
- **Vehicle detail, Services section.**
  - One row per applicable rule: last done, next due (km / date) and level badge.
  - The existing Alerts section gets an Acknowledge button.
- **`/app/settings` (Fleet Manager writes, Owner reads; matrix §6.2).**
  - **Service rules:** add, edit or deactivate rules. A rule applies to a vehicle type or to one vehicle, with a km interval, a months interval, or both.
  - **Alert thresholds:** the `alert.*` settings with validation (positive integers).
- **Shared code.** Zod schemas sit in `features/service-rules/schema.ts` and `features/settings/schema.ts`. Writes go through server actions (rules 4 and 5).

## Scope

**In:**

- pg_cron install and two schedules.
- The four engine fixes above.
- Alerts inbox and header bell.
- Vehicle Services section and acknowledging on the vehicle page.
- Rules and thresholds UI.
- pgTAP, Vitest and Playwright tests.

**Out:**

- Email, SMS and push notifications (FR-ALR-06, POC).
- Changing the alert *types* or adding new ones.
- Users page (step 7).
- Reports and dashboards beyond the bell (step 6).
- Editing units, currency or timezone settings.
- Deleting rules. Deactivating them is enough, and history stays explainable.

## Impact

- **Data model:**
  - No new tables or columns.
  - One new extension (`pg_cron`, Supabase-managed, not an npm dependency).
  - Two cron jobs.
  - Two new `settings` keys.
  - Three update policies are replaced by one RPC.
- **Live data:**
  - Applying 0018 runs the sweep once. The 245 open alerts are re-levelled to today. Some will upgrade, and alerts whose rule or trip no longer applies will clear.
  - A before/after snapshot is taken, and the live apply needs your go-ahead.
- **Files:**
  - Around 20 new or changed: migration, test, 3 feature folders, 3 pages, the bell, the vehicle section, strings and nav.
- **Risk: medium.**
  - pg_cron runs as `postgres`, where `auth.uid()` is null. The audit trigger already allows for this (0003, line 12).
  - Cron cannot be exercised end-to-end from this machine. The sweep functions are tested directly, and the schedule is checked by reading `cron.job`.
- **Dependencies:** no new npm dependencies.

## Open questions

1. **One change or two?** Option A: engine, cron and inbox now, with the rules and thresholds UI as 008. Option B: all of step 5 in one change.
2. **Upcoming threshold by date.** ARCHITECTURE §7 and the seed use 30 days. BRD FR-ALR-04 gives 14 as an example. It becomes editable either way; which default?
3. **Cron timing.** pg_cron on Supabase runs in UTC. Option A: run hourly and act only when it is 02:00 in Rome (exact all year). Option B: fixed 01:00 UTC (02:00 in winter, 03:00 in summer).
4. **Acknowledgement hardening.** Replace the three direct update policies with `fn_acknowledge_alerts` (recommended, closes defect 3), or keep the policies and add a column-guard trigger?

## Decisions (2026-12-15)

1. **One change.** All of step 5 ships in 007.
2. **30 days** stays the default `alert.upcoming_days`. It becomes editable in Settings.
3. **Hourly job, gated to 02:00 Europe/Rome.** The nightly sweep runs when the local hour is 2. The weekly sweep runs on Monday at the same hour.
4. **Acknowledge through `fn_acknowledge_alerts`.** The three direct update policies are dropped. Not objected to when the decisions above were taken.
5. **No party panel.**
