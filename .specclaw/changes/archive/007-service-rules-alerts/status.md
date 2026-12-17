# Status: Service rules, the alert engine on a schedule, and the alerts inbox

**Change:** 007-service-rules-alerts
**Started:** 2026-12-15
**Last Updated:** 2026-12-15

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Proposal | ✅ Approved |  |
| Spec | ✅ Done |  |
| Design | ✅ Done |  |
| Tasks | ✅ Done |  |
| Build | ⏳ Pending |  |
| Verify | ✅ Passed | PASS |
| Archived | ✅ Done |  |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0

## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|

## Notes

- Live probe 2026-12-15 (read-only): pg_cron 1.6.4 available, not installed; 8 service rules; 351 service_status rows; 245 open alerts, 0 acknowledged.
- T1/T2 2026-12-15: dry run of every suite with 0018 inlined — 263 passed, 0 failed (226 earlier + 37 new). Post-dry check: pg_cron not installed, 0 jobs.* keys, 245 open / 434 total alerts, 3 ack policies, 351 status rows — nothing persisted.
- T3 2026-12-15 17:20 UTC: 0018 applied live after a successful before-snapshot (chained). First run: {nightly: true, weekly: true}.
  - Before: pg_cron none; 434 alerts total, 245 open; 351 status rows (68 upcoming / 25 due / 77 overdue / 181 ok); 3 ack policies.
  - After: pg_cron 1.6.4; job `fleet-hourly` `0 * * * *` active; 439 total (non-decreasing, AC-16), 250 open; 350 status rows (67 / 9 / 97 / 177); 0 ack policies; jobs.* stamps set.
  - The removed status row is DEMO-004's overridden type-level engine_oil (defect 1, now fixed); 0 open service alerts without a status row.
  - New: 2 open_trip_stale alerts for trips open since 2026-12-04. Levels moved because they were last computed at seed time.
  - Vehicles, rules, maintenance, issues and trips counts unchanged. db:test live: 263/263. Types regenerated.
- T5/T6: select-all folded into alert-inbox.tsx (selection is client state there), so no select-all.tsx; format.ts added for source links and Rome times. Inbox vehicle filter reuses maintenance vehicleOptions.
- T7: first alerts.spec run failed AC-14 — the thresholds form had a `key` of its values, so a successful save remounted it and dropped the "saved" message. The save itself had worked (alert.stale_trip_days 7→8 live). Key removed; the value was restored to 7 (one-row update, `where value = 8`) — this reverts the test's own side effect.
- T7 gate: alerts.spec 4/4; full e2e serially on a production server 57 passed / 19 skipped / 0 failed; lint 0; tsc 0; vitest 361/361; db:test 263/263; build OK.
- E2E leaves behind: acknowledged alerts (2 per run) and the deactivated vehicle rule `e2e_check` on DEMO-004 (reactivated, not duplicated, by the next run).
- Verify round 1 (independent agent): PARTIAL — 14/16 MET, AC-11 nuance, AC-12 partial; 1 BLOCK.
  - BLOCK confirmed live (read-only `has_function_privilege`): anon and authenticated could execute fn_raise_alert, fn_clear_alerts_for_source, fn_sync_document_alerts, recalc_service_status, fn_nightly_alert_sweep, fn_weekly_stale_trip_sweep (pre-existing since 0004/0010).
  - Fix: migration 0019 revokes them from public, anon and authenticated, plus 6 pgTAP assertions in 130. Dry run with 0019 inlined: 269/269. Not yet applied live (needs go-ahead).
  - WARN paging: inbox now pages (`page` param, Previous/Next, stable order by id).
  - WARN AC-12: the e2e test now asserts the bell text equals the default total (or 99+) and covers paging. Spec FR-6, FR-8 and AC-12 amended.
- Verify round 2 (2026-12-16): 0019 applied live after a before-snapshot. Six alert writers are now false for anon and authenticated; fn_acknowledge_alerts and fn_save_maintenance are unchanged. db:test live 269/269 (one earlier attempt failed on a TLS error before any test ran). The first e2e re-run failed AC-12 on a real bug: InboxFilters and AlertInbox shared a sibling key, so filter bars piled up on every filter or page change. Fixed with distinct key prefixes and confirmed by a probe (1 bar after next/prev). Final e2e 57 passed / 19 skipped / 0 failed.
