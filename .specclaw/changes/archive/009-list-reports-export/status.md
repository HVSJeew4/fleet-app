# Status: List reports with Excel and CSV export

**Change:** 009-list-reports-export
**Started:** 2026-12-16
**Last Updated:** 2026-12-16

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
**Failed:** 



## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|


## Issues


- T1 2026-12-16: 0021 (six fn_report_* functions) and pgTAP 150 (51 assertions). Dry run with 0021 inlined in every suite: 361 passed, 0 failed (310 + 51). Two fixture fixes on the way (driver 1 already has the seeded open trip; uuid casts in a union). Post-check: 0 report functions, 0 TEST-15x vehicles, 0 T150 parts, 0 t150 rules live.
- T2 2026-12-16: 0021 applied live after go-ahead. Before/after: report functions 0 → 6; vehicles 50, trips 1,504, maintenance 377, refuels 2,926, alerts 443 unchanged. anon cannot execute any of the six; authenticated can. Owner, 2026-01-01 … 2026-12-16: maintenance 202, breakdowns 39, trips 1,454 (l/100 km 32.01, same as the dashboard), fuel 2,830, parts lines 27; expiry next 90 days 228. Types regenerated.
