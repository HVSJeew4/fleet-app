# Proposal: List reports with Excel and CSV export (step 6, part 2)

**Created:** 2026-12-16
**Status:** 🟡 Draft

## Problem

BRD §7.7 asks for six **list reports**: "maintenance history, breakdown log, trip log, fuel log, parts usage, and an expiry calendar. Each list can be filtered and exported to Excel or CSV."

- Today the Fleet Manager keeps this history in an Excel sheet (BRD §3). They will keep sending figures to the owner, an accountant or a garage as spreadsheets. Without export, the system is a dead end for them.
- 008 shipped the dashboard and the vehicle report. `/app/reports` currently says the list reports "arrive in the next update".
- Some data can be seen today but not exported: the maintenance list (004) is the only fleet-wide list, and it has no export. Trips and fuel have no fleet-wide screen at all; the "Trips and fuel" nav item is still "soon".

## Proposed solution

**One definition per report, used twice.** Each report is one server-side module with:

- a Zod filter schema: the shared 008 range and vehicle, plus that report's own filters;
- a query;
- an ordered column list (header, value, format).

The page renders a table from that definition, and the export route writes a file from it. The two cannot disagree on rows or columns.

**The six reports, under `/app/reports/<slug>`:**

| Report | Rows | Date used | Extra filters |
|---|---|---|---|
| Maintenance history | `maintenance_records` | record date | type, category, performed by |
| Breakdown log | `issues` with severity major or vehicle_stopped | reported_at (Rome) | severity, status |
| Trip log | closed trips from `v_trip_metrics` (distance, litres, l/100 km) | end_at (Rome) | driver |
| Fuel log | `refuels` | at (Rome) | — |
| Parts usage | `maintenance_parts` lines with their record and part | record date | part, category |
| Expiry calendar | current documents (not superseded) | expiry date | document type |

- **Paging.** The pages are paged at 50 rows, with the true count shown.
- **Totals.** Where they make sense (cost, litres, km), a totals row covers the whole filtered set. It is computed in SQL, not by summing the visible page.

**Export: `GET /app/reports/<slug>/export?format=xlsx|csv&<same filters>`.** It is a route handler.

- It runs `requireRole` (console roles only) and the same Zod parse, then calls the same query unpaged.
- It is capped at **10,000 rows**. Above the cap it refuses with a clear message instead of silently cutting the file. The live data is about 1.5k trips and 2.9k refuels a year, so the cap leaves a lot of room.
- **CSV** is UTF-8 with a BOM, so Excel opens accents correctly. Fields are quoted per RFC 4180.
- **Formula injection is neutralised.** A cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. Free text comes from drivers (issue descriptions, locations), so this matters.
- **XLSX** is written with `xlsx` 0.18.5, write-only, as decided in 008. Numbers stay numbers and dates stay dates, so the client can sum them in Excel.
- **File name:** `fleet-<report>-<from>_<to>.xlsx`.
- **The export runs as the caller.** It goes through RLS with the user's session, never the service role, so it exports only what that user may see.

**Reports home.** `/app/reports` lists the six reports and the 008 vehicle report.

## Scope

### In scope

- The six list reports (pages, filters, paging, totals) and their export as XLSX and CSV.
- A shared report table component, with columns, formats, the totals row and the "no rows in this range" state.
- The CSV writer and escaping as a pure function, unit-tested for quoting, BOM and formula injection.
- Any SQL a report needs that the views lack. Expected: one `security invoker` function per report that needs totals, or none if PostgREST aggregates suffice. That is decided in design.
- Vitest (filters, CSV, columns), pgTAP for any new function, and Playwright: open each report, filter it, and download XLSX and CSV, checking the file's header row and row count.

### Out of scope

- Scheduled or emailed reports (no email in the POC).
- PDF export; the browser's print covers the vehicle report.
- A fleet-wide "Trips and fuel" console screen (the nav item stays "soon"). The trip log and fuel log reports cover the read need.
- Excel **import** (step 7), and the `xlsx` upgrade review that must come before it.
- Custom column choice or saved filters.

## Impact

- **Files affected:** about 30 (6 report definitions, the shared table, the CSV writer, the export route, 7 pages, strings, tests).
- **Complexity:** medium. The reports are uniform, and the risk is in getting six queries and their filters right.
- **Risk:** low to medium.
  - All reads, with no data changes.
  - The main risks are rows leaking past RLS in an export (mitigated: the user's session) and spreadsheet formula injection (mitigated: escaping, with tests).

## Open questions

1. **Expiry calendar's range.**
   - Option A, recommended: default to **the next 90 days, with expired documents shown first**. A calendar is about what's coming, not the last 12 months.
   - Option B: the same last-12-months default as everything else.
2. **Should the expiry calendar include services due** (from `service_status`, next due date)?
   - Option A, recommended: **documents only.** Services due are already in the alerts inbox and the vehicle page, and they are due by km as well as date, which doesn't fit a calendar.
   - Option B: documents and date-based services.
3. **Who may export?** The matrix gives the Editor "Read" on dashboards and reports.
   - Option A, recommended: **Owner, Fleet Manager and Editor.** Exporting is reading.
   - Option B: Owner and Fleet Manager only.
4. **Party panel:** skip, as for 005–008 (recommended).

---

**To proceed:** Review this proposal and approve to begin planning.

## Decisions (2026-12-16)

1. **Expiry calendar range: the next 90 days by default** (today → today + 90). Anything already expired or overdue is always shown first, whatever the range start.
2. **The expiry calendar includes date-based services.** Rows come from current documents (`v_vehicle_documents.is_current`) and from `service_status` rows with a `next_due_date`, each with its level. A service due by km only has no date and is not on the calendar; the alerts inbox and the vehicle page still show it.
3. **Export: Owner, Fleet Manager and Editor**, the same as reading the reports.
4. **No party panel** (as for 005–008).
