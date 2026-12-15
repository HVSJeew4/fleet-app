# Status: Issue reporting and the issue workflow

**Change:** 006-issue-reporting
**Started:** 2026-12-15
**Last Updated:** 2026-12-15

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Proposal | ✅ Approved |  |
| Spec | ✅ Done |  |
| Design | ✅ Done |  |
| Tasks | ✅ Done |  |
| Build | 🔨 In_progress |  |
| Verify | ⏳ Pending |  |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0



## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|


## Issues



**T3 (2026-12-15):** 0017 applied live. Process slip: the before-snapshot query failed on a UNION type error and the chained command applied the migration anyway. Baseline taken instead from the earlier same-day issue counts (confirmed unchanged by the 006 dry-run check) plus the audit log: the apply changed exactly 36 issues rows (all minor + fixed_by_driver, reported → resolved, one instant), no vehicles rows, no alerts. After: resolved 27 → 63, minor-fixed-reported 0, major reported 1 and vehicle_stopped acknowledged 1 unchanged (AC-8). Live db:test 226/226. Types regenerated.
