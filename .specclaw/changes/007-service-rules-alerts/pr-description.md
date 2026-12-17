# 007: Service rules, the alert engine on a schedule, and the alerts inbox

> **Stacked on #006** (`specclaw/006-issue-reporting`), which sits on 005, 004 and 003. Review this PR against the 006 branch. Once the PRs below it merge, it will be re-pointed at `main`.

## What it does

This is build plan step 5. The alert engine has existed in SQL since change 001, but nothing ran it on a schedule. Alert levels on the live project had frozen at the state they had when the seed ran.

This PR schedules the engine and fixes four defects in it. It also adds the screens where people see and act on alerts, and where the Fleet Manager manages service rules and thresholds. Covers BRD FR-ALR-01 … 07. FR-ALR-08, the driver warnings, shipped in 005.

**Console**

- **`/app/alerts`, the alerts inbox.**
  - Open alerts, worst first, in pages of 50 with Previous / Next.
  - Filters for type, level, vehicle, and unacknowledged or all.
  - Acknowledge one alert, or select several and acknowledge them together.
  - Each alert links to where it gets fixed: the issue, the part, or the vehicle.
  - Shows when the nightly check last ran.
  - Owner, Fleet Manager and Editor can all acknowledge.
- **Header bell.**
  - Shows the number of unacknowledged alerts, or "99+" above 99.
  - Red when any is overdue or expired, amber otherwise.
  - Links to the inbox.
- **Vehicle page.**
  - A new **Services** section: each applicable rule with its interval, last done, next due, and a level badge.
  - The Alerts section gains Acknowledge buttons.
- **`/app/settings`.**
  - The Fleet Manager can add, edit and deactivate service rules, for a vehicle type or for one vehicle, by km, by months, or both. Rules are deactivated, never deleted.
  - The Fleet Manager can edit the six alert thresholds. A save re-rates the fleet at once.
  - The Owner sees everything read-only. The Editor is sent to the dashboard.
- The Alerts and Settings menu items are now live.

## Database: migrations 0018 and 0019 (both applied live)

**0018**

- **Schedule.**
  - Installs `pg_cron` and schedules one job, `fleet-hourly`, to run `0 * * * *`.
  - `fn_run_scheduled_jobs` runs the nightly sweep at 02:00 Europe/Rome and the weekly stale-trip sweep on Mondays at 02:00. Because the time is checked in Rome, daylight saving is handled.
  - Each sweep catches up if its last run is more than 25 hours old (nightly) or 8 days old (weekly).
  - Last-run times are stored in `settings` (`jobs.*`).
- **Engine fixes.**
  - A rule that no longer applies to a vehicle (deactivated, overridden by a vehicle rule, or a type mismatch) has its alert cleared and its derived status row removed.
  - Editing a rule recomputes the vehicles it affects, and changing an `alert.*` threshold re-runs the sweep, so nothing waits for the next write.
  - Closing a trip clears its stale-trip alert.
- **Acknowledgement.**
  - `fn_acknowledge_alerts` is the only way to acknowledge, and it changes only the two acknowledgement columns.
  - The three direct update policies are dropped. They had let any console user rewrite an alert's level or clear it.

**0019, added at verify**

- Revokes client execute rights on the six functions that write alerts: `fn_raise_alert`, `fn_clear_alerts_for_source`, `fn_sync_document_alerts`, `recalc_service_status` and both sweeps.
- Since 0004, anon and signed-in users could call them through the API and create, change or clear any alert. Triggers and the other elevated functions still call them as the owner, so nothing breaks.

**Live effect**

- After the first run, open alerts went from 245 to 250, and the total went from 434 to 439, so no alert row was deleted.
- One derived status row went: DEMO-004's overridden engine-oil row, which was fix 1 above.
- Two genuine stale-trip alerts appeared.
- Every snapshot is in `status.md`.

## Verification (`verify-report.md`: PASS, 16 of 16 criteria)

| Gate | Result |
|---|---|
| lint, typecheck | clean |
| Vitest | 361/361 |
| pgTAP (live) | 269/269, including `130_alerts_engine` (43 assertions) |
| Playwright | 57 passed, 19 skipped, 0 failed, run serially on a production build. `alerts.spec` 4/4: bell and inbox with paging and acknowledgement; Services and acknowledgement on the vehicle page; vehicle rule create and deactivate; thresholds for the Fleet Manager, read-only for the Owner, no entry for the Editor. |
| next build | OK |

The independent review returned PARTIAL at first: one blocker (0019) and two test or paging gaps. All were fixed. The e2e re-run also caught a stacking filter-bar bug, caused by duplicate sibling keys, which is fixed too.

## Follow-ups

- **Thresholds:** save them through one RPC that writes every key and sweeps once. Today each changed key sweeps separately.
- **Editor access to Settings:** ARCHITECTURE §6.2 gives the Editor "Read" on rules and settings, but the app keeps them out of Settings. Confirm with the client.
- **Tests:** add pgTAP for a malformed timezone, and unit tests for the alert link and Rome-time helpers.
- **E2E side effects:** the e2e tests acknowledge 2 alerts per run and leave the deactivated rule `e2e_check` on DEMO-004. Nothing is deleted.
- **Still open from 006:**
  - the `logRefuel` closed-trip replay;
  - the login rate-limit message.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
