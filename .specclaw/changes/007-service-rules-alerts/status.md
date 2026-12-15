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
| Verify | ⏳ Pending |  |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0

## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|

## Notes

- Live probe 2026-12-15 (read-only): pg_cron 1.6.4 available, not installed; 8 service rules; 351 service_status rows; 245 open alerts, 0 acknowledged.
- T1/T2 2026-12-15: dry run of every suite with 0018 inlined — 263 passed, 0 failed (226 earlier + 37 new). Post-dry check: pg_cron not installed, 0 jobs.* keys, 245 open / 434 total alerts, 3 ack policies, 351 status rows — nothing persisted.
