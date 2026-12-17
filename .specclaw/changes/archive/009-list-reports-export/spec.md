# Spec: List reports with Excel and CSV export (step 6, part 2)

**Change:** 009-list-reports-export
**Source:** BRD §7.7: "List reports: maintenance history, breakdown log, trip log, fuel log, parts usage, and an expiry calendar. Each list can be filtered and exported to Excel or CSV." ARCHITECTURE §2: "Export | SheetJS | Excel and CSV export of reports". Matrix §6.2: "Dashboards and reports | Full | Full | Read | None".
**Decisions:** proposal.md, "Decisions (2026-12-16)".

## Definitions (as in 008 unless stated)

- **Rome date.** A timestamp belongs to the calendar day it falls on in Europe/Rome. Ranges are inclusive at both ends.
- **Breakdown.** An issue with severity `major` or `vehicle_stopped`.
- **Trip distance.** `end_odometer_km − start_odometer_km` of a closed trip.
  - The trip log shows each trip's distance as recorded.
  - The trip log **total** counts positive distances only, as the dashboard does.
  - The total l/100 km is `sum(litres) × 100 / sum(distance)` over trips whose `litres_per_100km` is not null, as in 008.
- **Current document.** `v_vehicle_documents.is_current`.
- **Days left.** `due date − today (Rome)`. Negative means overdue or expired.

## Functional requirements

### Database

- **FR-1 — Six report functions.**
  - Each is `security invoker` and `stable`, and checks role and range through `fn_report_guard` (42501 for anyone but an active owner, fleet_manager or editor; 22023 for a reversed range or one over 1830 days).
  - Each takes `p_from date, p_to date, p_vehicle_id uuid default null`, then its own filters (all `default null`, meaning "any"), and returns one row per line.
  - Every row also carries the **totals over the whole filtered set**, as window columns. A paged read therefore still shows the true totals.
  - Execute is revoked from public and anon, and granted to authenticated.

| Function | Rows | Date filtered | Own filters | Order | Totals |
|---|---|---|---|---|---|
| `fn_report_maintenance` | maintenance_records | `date` | `p_record_type`, `p_category`, `p_performed_by` | date desc, created_at desc, id | labour, parts, total cost; downtime days |
| `fn_report_breakdowns` | breakdown issues | Rome date of `reported_at` | `p_severity` (major or vehicle_stopped), `p_status` | reported_at desc, id | count, driver cost |
| `fn_report_trips` | closed trips (v_trip_metrics) | Rome date of `end_at` | `p_driver_id` | end_at desc, id | distance (positive only), litres, fuel cost, l/100 km |
| `fn_report_fuel` | refuels | Rome date of `at` | — | at desc, id | litres, cost |
| `fn_report_parts_usage` | maintenance_parts lines | record `date` | `p_part_id`, `p_category` (the part's) | date desc, part name, id | line cost (quantity × unit cost) |
| `fn_report_expiry` | current documents with an expiry date, and service_status rows with a `next_due_date` | due date | `p_kind` (`document` or `service`) | due date asc, registration, item | count |

- **FR-2 — Row contents** (with the vehicle registration on every row):
  - **maintenance:** id, date, vehicle, record type, category, service type, problem, work done, performed by, garage name, labour cost, parts cost, total cost, downtime days (null without both ends).
  - **breakdowns:** id, reported at, vehicle, severity, category, status, description, location, odometer, reporter name, fixed by driver, driver cost.
  - **trips:** id, start at, end at, vehicle, driver name, start km, end km, distance, litres, fuel cost, l/100 km.
  - **fuel:** id, at, vehicle, driver name (from the trip), odometer, litres, cost, cost per litre (null when litres is 0), location.
  - **parts usage:** id, date, vehicle, maintenance record id, part id, part number, part name, part category, quantity, unit, unit cost, line cost.
  - **expiry:** kind, item (document type or service type), vehicle, due date, days left, level (`fn_document_level` for documents, `service_status.level` for services), reference (document provider and number), ref id.
- **FR-3 — Expiry calendar overdue rule.** An item already past due (due date before today, Rome) is included **whatever `p_from` is**, as long as it is ≤ `p_to`. Overdue items sort first because the order is due date ascending.

### Console

- **FR-4 — Report pages, `/app/reports/<slug>`.** Slugs: `maintenance`, `breakdowns`, `trips`, `fuel`, `parts-usage`, `expiry`. Owner, fleet_manager and editor can open them; a driver is sent to `/driver`, and an unknown slug gets 404. Each page shows:
  - the 008 range filter and vehicle filter;
  - the report's own filters as selects;
  - the totals row;
  - the table, paged at 50 with "Showing a–b of n" and Previous / Next;
  - two export buttons, Excel and CSV.
- **FR-5 — Filters in the URL.**
  - Params: `from`, `to`, `vehicle`, the report's own keys and `page`.
  - Invalid values are dropped, never errors.
  - Changing any filter resets to page 1 and keeps the others.
  - The default range is the last 12 months, except the expiry calendar, which defaults to the **next 90 days** (today to today + 90). Its presets are Next 30, 90 and 180 days.
- **FR-6 — Links.** Vehicle cells open `/app/vehicles/{id}`. A maintenance row opens its record, a breakdown row opens its issue, and a parts-usage row opens its record and its part.
- **FR-7 — Empty and failed states.**
  - With no rows, the page says "No rows in this range" and the export buttons are disabled.
  - A failed query shows the error card, never an empty table.
  - Null cells render "—".
- **FR-8 — `/app/reports` home.** It lists the six reports and the vehicle report, each with a one-line description. The "arrive in the next update" note is removed.

### Export

- **FR-9 — `GET /app/reports/<slug>/export?format=xlsx|csv&<filters>`.**
  - It takes the same roles, enforced the same way as the console pages (a driver goes to `/driver`, a signed-out user to the login page), the same filter parsing (`page` is ignored), and the same function, unpaged, through the caller's session. The service role is never used.
  - An unknown slug or format gets 404 or 400.
  - Above **10,000 rows** it returns 413 with a plain message, and the page disables the buttons and says why.
- **FR-10 — Columns.** The file has the page's columns in the page's order and the same headers, with a final totals row labelled "Total". Enum values are written as their display labels.
- **FR-11 — CSV.**
  - UTF-8 with a BOM, comma-separated, CRLF line ends, and RFC 4180 quoting (a field containing `"`, `,`, CR or LF is quoted, with `"` doubled).
  - Numbers are plain, with `.` as the decimal point and no grouping.
  - Dates are `YYYY-MM-DD`; timestamps are `YYYY-MM-DD HH:mm` in Rome time. Null is an empty field.
  - **Formula injection:** a text cell starting with `=`, `+`, `-`, `@`, TAB or CR is prefixed with `'`. Numeric cells are never prefixed.
- **FR-12 — XLSX.**
  - One sheet named after the report, written with `xlsx` (write only).
  - Numbers are numeric cells, and dates and timestamps are date cells (timestamps at their Rome wall time).
  - Text cells get the same formula-injection prefix.
  - The header row is bold if the library allows it; this is not required.
- **FR-13 — File name.** `fleet-<slug>-<from>_<to>.<ext>`, sent as an attachment with the right content type.
- **FR-14 — Strings.** All headers, labels and messages live in `lib/strings.ts`.

## Non-functional

- **NFR-1.** Rows, filters, totals and date-to-day rules are all in SQL (CLAUDE.md rule 3). TypeScript only formats.
- **NFR-2.** One report definition per report drives both the page and the export (proposal), so the two cannot disagree on columns or rows.
- **NFR-3.** No new dependency, and no data changes. The migration adds functions only.
- **NFR-4.** The checks are lint, typecheck, Vitest, db:test (every suite), build, and Playwright serially on a production server.

## Acceptance criteria

| AC | Criterion | Evidence |
|---|---|---|
| AC-1 | Each function returns exactly the in-range fixture rows: both ends inclusive, Rome boundaries for timestamps, the vehicle filter honoured. | pgTAP 150 |
| AC-2 | Each function's own filters narrow the rows. A minor issue never appears in breakdowns, and an open trip never appears in trips. | pgTAP 150 |
| AC-3 | Totals match hand-computed fixture figures and are identical on every row. The trip total distance excludes non-positive trips, and the total l/100 km follows the definition. | pgTAP 150 |
| AC-4 | Expiry: a current document and a date-based service in range appear with the correct level and days left. A superseded document, a km-only service and an item after `p_to` do not appear. An overdue item before `p_from` appears first. | pgTAP 150 |
| AC-5 | A driver and anon get 42501 from every function, and a reversed range gets 22023. | pgTAP 150 |
| AC-6 | Filter parsing: defaults (12 months, or the next 90 days for expiry); future presets; invalid own filters dropped; `page` clamped. | Vitest |
| AC-7 | CSV writer: BOM, CRLF, quoting, null, numbers, dates; every formula-injection trigger is prefixed and numbers are not. | Vitest |
| AC-8 | XLSX writer: reading the produced buffer back gives the header row, numeric cells as numbers, date cells as dates, the totals row, and the injection prefix. | Vitest |
| AC-9 | E2E: the Fleet Manager opens each of the six reports from `/app/reports`, and each shows its table or its empty state, with no error card. | Playwright |
| AC-10 | E2E: on the maintenance history, a type filter rewrites the URL and narrows the rows. The CSV download's header matches the page headers, and its data-row count equals the page's total. The XLSX download parses with the same header. | Playwright |
| AC-11 | E2E: the expiry calendar defaults to the next 90 days and shows at least one overdue or expired item first, if the live data has one; otherwise the test asserts the label. | Playwright |
| AC-12 | E2E: the Editor can download an export. A driver opening a report page or an export URL is sent to `/driver`. | Playwright |
| AC-13 | All earlier suites pass with 0021. | db:test |

## Edge cases

- **EC-1.** A report with more than 10,000 rows: the buttons are disabled with a note, and the route returns 413.
- **EC-2.** Free text containing commas, quotes, newlines or a leading `=` survives a CSV round trip and is never evaluated as a formula.
- **EC-3.** A refuel with 0 litres: cost per litre is null, shown as "—" and written as an empty CSV field.
- **EC-4.** A document with no expiry date is not on the calendar.
- **EC-5.** A page number beyond the last page shows the empty page with the true total and a Previous link, never an error.
- **EC-6.** A trip with no refuel: litres 0, l/100 km null, and it does not count toward the l/100 km total.
