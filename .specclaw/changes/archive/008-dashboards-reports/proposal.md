# Proposal: Fleet dashboard and vehicle report (step 6, part 1)

**Change:** 008-dashboards-reports
**Build plan:** ARCHITECTURE.md §15 step 6, "Dashboards, reports and Excel or CSV export."
**BRD:** §7.7 FR-RPT. Success measure §10: "The Owner can answer 'which trucks cost us the most, and why?' from the dashboard in under a minute." Journey 4: "the Owner opens the dashboard, sees cost per vehicle and the top problem trucks, and opens a vehicle page to see why."
**Date:** 2026-12-16

## Problem

The data now exists on the live project:

- 50 trucks;
- 1,499 trips and 2,924 refuels, covering December 2025 to December 2026;
- 377 maintenance records;
- 151 documents;
- live alerts.

There is still no way to see any of it as a picture. `/app/dashboard` is a placeholder and `/app/reports` is a "coming soon" stub. Nothing can be exported, although the BRD asks for "Each list can be filtered and exported to Excel or CSV".

The reporting views from 0006 exist, but `v_vehicle_summary` and `v_fleet_kpis` are all-time or this-month only. The BRD says "Every chart filters by date range, and by vehicle where relevant", so the dashboard cannot be built on those views alone.

One unrelated gap: the side nav still marks **Maintenance** and **Parts** as "coming soon", although both pages shipped in 003 and 004. A user can only reach them by URL.

## Proposed solution

### Database (one migration, 0020)

- **Two report functions.** Both are `security invoker`, so RLS applies: the Owner, Fleet Manager and Editor read, and the driver sees none (matrix §6.2: "Dashboards and reports | Full | Full | Read | None").
  - **`fn_fleet_dashboard(p_from date, p_to date, p_vehicle_id uuid default null)`** returns one `jsonb` document with every series on the BRD list. All arithmetic stays in SQL (CLAUDE.md rule 3). One round trip per dashboard load.
  - **`fn_vehicle_timeline(p_vehicle_id, p_from, p_to)`** returns one vehicle's events (maintenance, issues, trips, refuels, documents, alerts) in date order, for the vehicle report.
- **Tests.** A pgTAP suite checks the figures against hand-computed fixtures, and checks that a driver gets nothing.

### Console

- **`/app/dashboard`**, with date range presets (this month, last 3 / 12 months, year to date, custom) and an optional vehicle filter, both in the URL. It shows:
  - KPI cards: fleet status counts, open alerts by level, and cost, fuel, distance and stock value in the range;
  - charts: maintenance cost per month (line), cost per vehicle (ranked bar), cost by category, breakdowns per month and per vehicle, top 10 problem vehicles, distance per month, litres per 100 km per vehicle against the fleet average, fuel cost per month, downtime per vehicle, cost per km per vehicle, planned vs unplanned, and in-house vs driver vs external;
  - stock: value and low-stock items;
  - every vehicle bar links to its vehicle page (journey 4).
- **`/app/reports`**, with six list reports. Each has date range and vehicle filters, a dense table, and **Export to Excel / CSV**:
  - maintenance history;
  - breakdown log;
  - trip log;
  - fuel log;
  - parts usage;
  - expiry calendar (documents and date-based services due in the range).
- **Vehicle report** (`/app/reports/vehicles/[id]`): cost totals, distance, fuel trend, breakdown count, upcoming services and documents, and the event timeline, printable.
- **Export.** It is built on the server under the caller's session, in a route handler that checks the role again. It is never built from what the browser holds. A CSV is UTF-8 with a BOM, so Excel opens Italian characters correctly. Cells starting with `=`, `+`, `-` or `@` are prefixed with `'`, which stops formula injection when a description is opened in Excel.
- **Nav.** Dashboard and Reports are live, and Maintenance and Parts are fixed to show as built.

## Scope

**In:**

- Migration 0020 and its pgTAP tests.
- The dashboard.
- The six list reports with export.
- The vehicle report.
- The nav fix.
- Vitest and Playwright tests.

**Out:**

- Excel **import** (step 7).
- Scheduled or emailed reports (no email in the POC).
- PDF export (the browser can print the vehicle report).
- Custom report builders.
- Changes to the driver app.

## Impact

- **Data model:** no tables or columns change. Two read-only functions are added, and no data changes.
- **Live apply:** 0020 creates functions only. It still needs your go-ahead, as always.
- **Dependencies:** none new. `recharts` 3.11 and `xlsx` 0.18.5 are already in `package.json`, but see open question 2 about `xlsx`.
- **Size:** large. Around 30 files: the migration, tests, about 15 chart components, report pages, the export route and helpers.
- **Risk: medium.**
  - The figures are the risk. A wrong cost-per-km on the Owner's screen is worse than no figure. Every metric gets a pgTAP fixture test with known numbers.
  - Recharts components render on the client only, so the page passes them plain series data from the server.

## Open questions

1. **One change or two?**
   - Option A: all of step 6 in 008.
   - Option B: 008 is the dashboard and the vehicle report; 009 is the list reports and export.
2. **`xlsx` 0.18.5.** The npm registry's last SheetJS release has known advisories (prototype pollution and ReDoS). Both are in **parsing**; export only writes. The fixed releases are published only on SheetJS's own CDN. What should export use?
   - Option A: keep 0.18.5, used for writing only (low risk now; revisit for import in step 7).
   - Option B: switch to the SheetJS CDN build 0.20.x now (a dependency source change).
   - Option C: CSV now, `.xlsx` later.
3. **Default date range** for the dashboard and reports: the last 12 months, year to date, or this month?

## Decisions (2026-12-16)

1. **Two changes.** 008 is the fleet dashboard, the vehicle report, `fn_fleet_dashboard`, `fn_vehicle_timeline` and the nav fix. **009** is the six list reports, the export route and Excel/CSV, so `/app/reports` gets its lists in 009. In 008, `/app/reports` shows the vehicle report picker only.
2. **`xlsx` 0.18.5 stays, write-only.** It is not used in 008. It must be revisited before Excel import in step 7, which parses untrusted files.
3. **Default range: the last 12 months**, from the first day of the month 11 months back to today.
4. **No party panel** (as for 005–007).

The scope in this change is therefore: migration 0020 (both functions), its pgTAP tests, `/app/dashboard`, `/app/reports` (vehicle picker) and `/app/reports/vehicles/[id]`, the nav fix, Vitest and Playwright. The "List reports" and "Export" bullets above move to 009.
