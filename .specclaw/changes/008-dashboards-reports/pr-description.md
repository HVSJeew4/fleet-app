# 008: Fleet dashboard and vehicle report

> **Stacked on #007** (`specclaw/007-service-rules-alerts`), which sits on 006, 005, 004 and 003. Review this PR against the 007 branch. Once the PRs below it merge, it will be re-pointed at `main`.

## What it does

This is build plan step 6, part 1. It replaces the placeholder dashboard with the real one, and adds the vehicle report. The six fleet list reports and their Excel/CSV export are change 009 (proposal decision).

It covers BRD §7.7 ("Every chart filters by date range, and by vehicle where relevant") and journey 4 ("sees cost per vehicle and the top problem trucks, and opens a vehicle page to see why").

**Console**

- **`/app/dashboard`** (Owner, Fleet Manager, Editor).
  - **Range filter.** Presets: This month, Last 3 months, Last 12 months (the default) and Year to date. Custom dates are also available, and so is a vehicle filter. The range lives in the URL, so a view can be linked. An invalid or reversed range falls back to the default.
  - **KPI cards, "now":**
    - vehicles by status;
    - open service and document alerts (upcoming, due, overdue or expired);
    - stock value and the number of parts below minimum.
  - **KPI cards, for the range:** maintenance cost, fuel cost, distance, fleet l/100 km and maintenance cost per km.
  - **12 charts:**
    - per month: maintenance cost, fuel cost, breakdowns and distance;
    - per vehicle, top 15: cost, breakdowns, l/100 km (with a fleet-average line), downtime and cost per km;
    - shares: cost by category, planned vs unplanned, and who did the work.

    A vehicle bar opens that vehicle's page. Every chart has a "Show as table" view, and a chart with nothing in the range says "No data in this range" rather than drawing zeros.
  - **Top 10 problem vehicles:** ranked by breakdowns, then by repair cost. Each row opens the vehicle report for the same range.
  - **Low stock:** the worst ten parts, each linking to its part page.
  - **Vehicle filter:** the per-vehicle rankings are replaced by a "Showing one vehicle" note.
  - **If the query fails:** an error card, never zeros.
- **`/app/reports`.** Pick a vehicle and open its report. A note says the list reports arrive in the next update.
- **`/app/reports/vehicles/[id]`.**
  - Range totals, with the fleet average beside the vehicle's consumption.
  - Fuel consumption and maintenance cost per month.
  - The Services section from 007, and the current documents (read-only).
  - An event timeline: maintenance, issues, trips, refuels, document expiries and alerts. Newest first, capped at 500.
  - A **Print** button. Print CSS hides the sidebar, the header and the filters.
- **Nav.**
  - Reports is live.
  - Maintenance and Parts are marked live too. They shipped in 003/004, but their flags were never flipped.
  - The phone bottom bar now scrolls sideways. A manager has eight items, which is wider than a 375px screen.

## Database: migration 0020 (applied live)

- **`fn_fleet_dashboard(from, to, vehicle?)`** returns the whole dashboard as one jsonb document, in one round trip.
  - Range figures use Rome calendar days. A breakdown is a `major` or `vehicle_stopped` issue. Planned work is `service`.
  - l/100 km comes from trips that have fuel, so litres and distance come from the same trips.
  - Only trips with a positive distance count, so a mistyped odometer cannot subtract kilometres.
  - With a vehicle, every range figure is that vehicle's. The fleet average stays fleet-wide.
- **`fn_vehicle_timeline(vehicle, from, to)`** returns the report's events.
- **Shared guard, `fn_report_guard`:**
  - returns 42501 unless the caller is an active Owner, Fleet Manager or Editor (matrix §6.2: drivers get none);
  - returns 22023 for a reversed range or one longer than 5 years.
- All three are `security invoker`, so RLS still applies. Execute is revoked from `public` and `anon`, and granted to `authenticated`.
- **No tables, columns or data changed.**
  - The live apply took a snapshot first and after: functions went from 0 to 3, and vehicle, trip, maintenance and alert counts were unchanged.
  - The types were regenerated.

## Tests

| Check | Result |
|---|---|
| `npm run lint` | clean |
| `npm run typecheck` | clean |
| `npm test` (Vitest) | 379 / 379 — new: range schema (presets, fallbacks, Rome "today"), formatters (null → "—") |
| `npm run db:test` (pgTAP, live, rolled back) | 310 / 310 — new suite `140_dashboard.sql`, 41 assertions against hand-computed year-2000 fixtures |
| `npm run build` | OK |
| Playwright `dashboard.spec.ts` | 4 / 4 (AC-11 … AC-14) |
| Playwright full suite (production build, serial) | 56 passed, 23 skipped, 3 failed, 2 did not run (19.8 min) |

The three full-suite failures were timeouts in earlier specs (007 alerts AC-15, 004 maintenance AC-14+17 and AC-15) during a slow run. Rerunning the alerts and maintenance specs alone: **7 / 7 passed**, which also covers the 2 that did not run.

**Verify:** independent agent, **PASS**, all 14 ACs met, no BLOCK. WARN-1 (untested parts of the document) is fixed in this PR. See `verify-report.md`.

## Known and declared

- The fleet-average line is drawn in muted text ink, not amber as design D7 said. Status colours mean good or bad, and an average is neither.
- **Live test debris, removed:** a timed-out 004 e2e run left a repair record (`8509a3cc-…`, DEMO-001, €70). With the developer's go-ahead it was deleted as the Fleet Manager under RLS, and the ledger reversed its 2 units.

## Not in this PR

- The six fleet list reports and Excel/CSV export (change 009).
- Reviewing `xlsx` 0.18.5 before Excel import (step 7).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
