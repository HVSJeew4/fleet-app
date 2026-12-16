# Status: Fleet dashboard and vehicle report (step 6, part 1)

**Change:** 008-dashboards-reports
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
| Verify | ⏳ Pending |  |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0

## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|

## Notes

- Live volume 2026-12-16 (read-only): 1,499 trips (2025-12-21 … 2026-12-15), 2,924 refuels, 377 maintenance records (from 2022-12-10), 151 documents.
- T1/T2 2026-12-16: dry run with 0020 inlined in every suite — 302 passed, 0 failed (269 + 33). Post-dry check: 0 functions, 0 TEST- vehicles, 0 year-2000 trips live.
- T3 2026-12-16: 0020 applied live after go-ahead. Before/after: functions 0 → 3; vehicles 50, trips 1,499, maintenance 377, alerts 442 unchanged. anon cannot execute any of the three; authenticated can. Owner call for the last 365 days: 50 vehicles, 13 months, 32.01 l/100km, 38 breakdowns, 10 top problems. Types regenerated (+19 lines).
- T5/T6 2026-12-16: probed on a production build as Owner — dashboard renders all 12 charts and both tables with no console errors; the problem-table link opens the vehicle report (172 events for DEMO-003); print media hides the sidebar, header and filters. Polish after the screenshots: compact axis ticks, linear (not smoothed) lines so a month at €0 is not drawn below zero, cards no longer stretch to their row, tooltip text in the popover ink.
- Deviation from D7: the fleet-average reference line uses the muted text ink, not `--status-upcoming`. Status colours mean good/bad (CLAUDE.md, dataviz rules); an average is neither.
- Out-of-task fix: the phone bottom bar now scrolls sideways. FR-9 makes Maintenance, Parts and Reports built, so a manager has 8 items (~512px) on a 375px screen; without it the last items were unreachable. Fixed elements do not change scrollWidth, so responsive.spec would not have caught it.
- T7 2026-12-16: dashboard.spec 4/4 on console (driver project skips, as designed). Gate: lint 0, tsc 0, Vitest 379/379, db:test 302/302 live.
