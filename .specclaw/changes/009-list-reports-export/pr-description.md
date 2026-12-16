# 009: Six list reports with Excel and CSV export

> **Stacked on #008** (`specclaw/008-dashboards-reports`), which sits on 007, 006, 005, 004 and 003. Review this PR against the 008 branch. Once the PRs below it merge, it will be re-pointed at `main`.

## What it does

This is build plan step 6, part 2. It adds the six fleet list reports from BRD §7.7 and lets each one download as Excel or CSV. The dashboard and vehicle report shipped in 008.

**Console**

- **`/app/reports`** now lists the six reports, plus the vehicle report picker from 008.
- **`/app/reports/[slug]`**: one page renders all six reports:

  | Report | Filters | Totals row |
  |---|---|---|
  | Maintenance history | type, category, performed by | labour, parts, total cost, downtime days |
  | Breakdowns | severity, status | driver cost |
  | Trips | driver | distance, litres, fuel cost, fleet l/100 km |
  | Fuel | — | litres, cost |
  | Parts usage | part, category | line cost |
  | Expiry calendar | kind (document or service) | none |

  - Every report has the 008 range filter (presets, custom dates and vehicle), plus its own filters.
    - All filters live in the URL, so a view can be linked.
    - An invalid value is dropped rather than raising an error.
  - Tables are 50 rows a page, with "Showing 1–50 of 1,454" and Previous and Next links.
    - A page past the end shows the real total and a link back.
  - When a query fails the page shows an error card, never an empty table.
- **Expiry calendar** (developer decisions):
  - It defaults to the **next 90 days**, with presets for the next 30, 90 and 180 days.
  - Anything already **overdue or expired is always shown first**, whatever the range.
  - It lists current vehicle documents and services that have a due date. Services tracked only by km are left out, because they have no date.
- **Export** (Owner, Fleet Manager, Editor; developer decision):
  - **Export Excel** downloads a real `.xlsx`.
    - Dates are written as Excel dates (Rome wall time), so they sort and filter in Excel.
    - Numbers are written as numbers.
    - A "Total" row comes last.
  - **CSV (for other tools)** downloads UTF-8 with a BOM, comma-separated with CRLF line endings (RFC 4180).
  - Both exports contain exactly the rows and columns the page shows, across all pages. The file is named `fleet-<report>-<from>_<to>.<ext>`.
  - Text that starts with `= + - @`, a tab or a carriage return is prefixed with `'`, so a cell cannot run as a spreadsheet formula.
  - Exports are capped at 10,000 rows. Above the cap the buttons are disabled with a note, and the route returns 413.

## Database: migration 0021 (applied live)

- There are six functions, one per report: `fn_report_maintenance`, `fn_report_breakdowns`, `fn_report_trips`, `fn_report_fuel`, `fn_report_parts_usage` and `fn_report_expiry`.
  - Each calls 008's `fn_report_guard` first. Drivers get 42501, and a reversed range or one over 5 years gets 22023.
  - Totals come back as window columns, so one call gives the rows and the totals together.
  - Trip distance counts only positive distances, the same rule as the dashboard.
- All six are `security invoker` and `stable`, so RLS still applies.
  - Execute is revoked from `public` and `anon`, and granted to `authenticated`.
- **No tables, columns or data changed.**
  - The live apply took a snapshot before and after. Report functions went from 0 to 6, and data counts were unchanged.
  - The types were regenerated.

## Tests

| Check | Result |
|---|---|
| `npm run lint` | clean |
| `npm run typecheck` | clean |
| `npm test` (Vitest) | 414 / 414. New tests: CSV writer, XLSX writer, report params parsing |
| `npm run db:test` (pgTAP, live, rolled back) | 361 / 361. New suite `150_list_reports.sql`: 51 assertions against hand-computed fixtures |
| `npm run build` | OK |
| Playwright `reports.spec.ts` | 6 / 6 (AC-9 … AC-12, plus an export of more than 1,000 rows) |
| Playwright full suite (production build, serial) | 66 passed, 0 failed, 28 skipped (17.4 min) |

The 28 skips are console journeys skipping on the phone project, by design.

**Verify:** an independent agent found one blocking defect: exports over 1,000 rows were silently cut to 1,000, because PostgREST caps each response at `max_rows`. The default Fuel and Trips exports were affected. Fixed in this PR: exports now read in 1,000-row chunks and fail if the row count does not match the total. A new e2e exports the fuel log (more than 1,000 rows). Re-verify at `3ba0175`: **PASS**, with all 13 ACs met. One gap remains open and is not blocking: the anon pgTAP check covers one of the six functions, though the revoke in the migration covers all six. See `verify-report.md`.

## Known and declared

- Some values show raw keys, such as `brake_inspection` in the Service type and Item columns. Service type is free text, and the demo seed stores keys like this. Every other page shows it the same way, so the report doesn't relabel it.

## Not in this PR

- Reviewing `xlsx` 0.18.5 before Excel import (step 7). This PR only uses it to write files on the server; it never parses uploads.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
