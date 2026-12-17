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
| Verify | ✅ Passed | PASS |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0



## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|


## Issues



**T3 (2026-12-15):** 0017 applied live. Process slip: the before-snapshot query failed on a UNION type error and the chained command applied the migration anyway. Baseline taken instead from the earlier same-day issue counts (confirmed unchanged by the 006 dry-run check) plus the audit log: the apply changed exactly 36 issues rows (all minor + fixed_by_driver, reported → resolved, one instant), no vehicles rows, no alerts. After: resolved 27 → 63, minor-fixed-reported 0, major reported 1 and vehicle_stopped acknowledged 1 unchanged (AC-8). Live db:test 226/226. Types regenerated.

**T4–T6 (2026-12-15):** driver report screen, outbox kind 'issue', My issues; console board, detail with status actions, New issue, Log repair prefill (defaults record type to repair so the issue picker shows), nav live. Fix in review: reportIssue no longer refuses a closed trip itself — the DB replay rule accepts the driver's own id (EC-3) and refuses a new report (42501 → tripClosed). Same gap remains in 005's logRefuel (follow-up). tsc, lint clean; vitest 339/339.

**T7 (2026-12-15):** issues.spec.ts 4/4 (journeys 1 and 2, offline report, console create + owner read-only); a beforeAll resolves any 'E2E ' issue a failed run left open, through the app. Bug found and fixed: the driver screen was read from useSearchParams, so a router.refresh() in flight when the signal dropped froze screen changes offline; the screen now lives in React state mirrored to ?s=. Full gate: lint 0, tsc 0, vitest 339/339, db:test 226/226, build ok, e2e 53 passed / 15 skipped / 0 failed (serial, production server). Dev-server runs were flaky (cold compiles under 2–3 browser contexts), and a burst of sign-ins hit the Supabase auth rate limit, which the login page reports as 'email and password do not match' (follow-up).

**PR:** pending — open via https://github.com/HVSJeew4/fleet-app/compare/specclaw/005-driver-trips-offline...specclaw/006-issue-reporting?expand=1 (stacked on 005)
