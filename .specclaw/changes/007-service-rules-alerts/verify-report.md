# Verify report: 007-service-rules-alerts

**Change:** 007-service-rules-alerts (branch `specclaw/007-service-rules-alerts`, stacked on 006)
**Date:** 2026-12-16
**Verdict:** PASS. All 16 acceptance criteria are MET.

An independent verify agent returned PARTIAL at commit `3394b50`. It found one BLOCK and two partly met criteria. All three were fixed and re-verified (see "Resolved after review"). The final gate ran at commit `afedffc`.

## Gates

| Gate | Result |
|---|---|
| lint | exit 0 |
| typecheck | `tsc --noEmit` exit 0 |
| Vitest | 26 files, 361/361 (the verify agent re-ran it at `3394b50` with the same result) |
| pgTAP (live, 0018 and 0019 applied) | 269 passed, 0 failed, including `130_alerts_engine.sql` (43 assertions) |
| build | compiled; `/app/alerts`, `/app/settings`, `/app/settings/rules/new`, `/app/settings/rules/[id]` present |
| Playwright (serial, production server) | 57 passed, 19 skipped, 0 failed; `alerts.spec` 4/4 on the console project |

The 19 skips are by design. Each console journey skips on the phone project, and each driver journey skips on the desktop project.

## Acceptance criteria

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | MET | pgTAP 130: 02:30 Rome runs and stamps; 14:00 with a fresh stamp does nothing; a 30-hour-old stamp catches up; July 00:30 UTC counts as 02:30 Rome (summer time). |
| AC-2 | MET | pgTAP 130: Monday at 02:00 Rome runs; Tuesday with a fresh stamp does not; a 9-day-old stamp catches up. |
| AC-3 | MET (live) | `cron.job` holds exactly one row: `fleet-hourly`, `0 * * * *`, `select public.fn_run_scheduled_jobs()`, active. |
| AC-4 | MET | pgTAP 130: deactivating clears the alert and removes the status rows, the cleared alert stays as history, and reactivating raises it again. |
| AC-5 | MET | pgTAP 130: the override replaces the type rule's row and alert on a130 only; a131 keeps its own. |
| AC-6 | MET | pgTAP 130: a `jobs.*` write leaves the level unchanged; changing `alert.upcoming_km` re-levels at once. |
| AC-7 | MET | pgTAP 130: the weekly sweep flags a 10-day trip, and closing the trip clears the alert. |
| AC-8 | MET | pgTAP 130: owner, Fleet Manager and editor can acknowledge. A driver, an inactive manager and anon get 42501. Direct updates change 0 rows. No client can execute the six alert-writing functions (0019). |
| AC-9 | MET | pgTAP 130: acknowledging twice, or acknowledging a cleared alert, returns 0; an escalation un-acknowledges; EC-6 (empty list) returns 0. |
| AC-10 | MET | db:test 269/269 live with 0018 and 0019 applied; dry runs before each apply also passed (263/263 and 269/269). |
| AC-11 | MET | Vitest: the rule, threshold and alert-filter schemas. The "both scopes" case cannot be expressed: `scope` is an enum, and the transform nulls the other column. The test covers an invalid scope and a missing scope field. |
| AC-12 | MET | `alerts.spec` AC-12: the bell shows the default total (or "99+" above 99); the user pages past 50 and back, filters by level, and acknowledges an alert; the alert leaves the default list, appears under "All open" with the acknowledger, and the default total drops by one. |
| AC-13 | MET | `alerts.spec` AC-13: the rule is created, or reactivated on re-runs; the vehicle Services row shows a badge; after deactivation the row is gone. |
| AC-14 | MET | `alerts.spec` AC-14: the Fleet Manager saves a threshold, it persists after reload and is then restored; the owner sees settings read-only with no add or save; the editor is redirected to the dashboard. |
| AC-15 | MET | `alerts.spec` AC-15: Services rows render on the vehicle page, and an alert is acknowledged from the vehicle Alerts section. |
| AC-16 | MET (live) | Snapshots in status.md: total alerts 434 → 439 (non-decreasing), open 245 → 250, `jobs.*` stamps set. Vehicles, rules, maintenance, issues and trips counts are unchanged. |

## Resolved after review

1. **BLOCK: alert-writing functions were callable by clients.** This predates 007; the functions came from 0004 and 0010.
   - **Problem:** `fn_raise_alert`, `fn_clear_alerts_for_source`, `fn_sync_document_alerts`, `recalc_service_status`, `fn_nightly_alert_sweep` and `fn_weekly_stale_trip_sweep` run with elevated rights and check no role. They also kept the default execute grant for anon and authenticated. A read-only `has_function_privilege` check on the live project confirmed this.
   - **Fix:** migration 0019 revokes them from public, anon and authenticated, and pgTAP 130 gained 6 assertions for it.
   - **Callers:** every real caller is a trigger or another elevated function, so it runs as the owner. The suites where drivers raise alerts indirectly (a major issue, a backwards odometer reading) still pass.
   - **Apply:** applied live 2026-12-16 after a before-snapshot.
   - **Spec:** FR-6 amended.
2. **WARN: the inbox had no paging.** FR-8 asks for page size 50 with a total. The inbox now has a `page` URL parameter, Previous / Next links, and a stable order (`id` breaks ties). FR-8 amended.
3. **WARN, AC-12: the bell count was not asserted.** With about 250 open alerts the bell reads "99+", so a drop of one is not visible on it. The test now asserts the bell text equals the default total, and that the total drops. AC-12 amended.
4. **Bug found by the e2e re-run.** `InboxFilters` and `AlertInbox` were siblings with the same `key`. Every filter or page change therefore left the old filter bar in place, and they stacked visibly. The fix gives each its own key prefix. A browser probe confirmed one bar after Next and Previous.

## Remaining notes (not blocking)

- **Thresholds save:** each changed key is a separate write, and each `alert.*` write re-runs the nightly sweep. A save that changes several keys sweeps several times, and is not atomic if a later key fails. This is acceptable at 50 trucks. Follow-up: one RPC that writes all keys and sweeps once.
- **ARCHITECTURE §6.2 vs the spec:** the architecture gives the editor "Read" on service rules and settings. FR-15 keeps the editor out of `/app/settings`, matching the nav from change 001. The editor still sees each vehicle's rules in its Services section. To resolve with the client.
- **Untested paths:**
  - EC-7 (malformed timezone) has no pgTAP case.
  - Changing `vehicles.vehicle_type` triggers no recalc; FR-2 is satisfied on the next sweep.
  - `alertSourceHref` and `formatRomeDateTime` have no unit tests. The e2e tests cover vehicle links only.
- **Text and validation conventions:**
  - Zod messages and `'—'` placeholders are inline, which is the existing pattern in every feature schema. Strings move to `lib/strings.ts` only when translation arrives.
  - `ThresholdsForm` validates on the server only, not with the shared schema on the client.
- **E2E side effects on live data:**
  - each run acknowledges 2 alerts;
  - the vehicle rule `e2e_check` on DEMO-004 is left deactivated, and the next run reactivates it rather than duplicating it.
  - During the build, the first failed run changed `alert.stale_trip_days` from 7 to 8. It was restored to 7 (see status.md).
