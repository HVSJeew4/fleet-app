# Design: List reports with Excel and CSV export (step 6, part 2)

**Change:** 009-list-reports-export

## Approach

Six read-only SQL functions (migration 0021), one per report, compute the rows and their totals. A **report definition** in TypeScript names the function, parses the filters, and lists the columns. One generic page, `/app/reports/[slug]`, and one generic export route, `/app/reports/[slug]/export`, both work from that definition. No new tables, views or dependencies are added.

## Decisions

**D1 — A function per report, not PostgREST selects.**

- Three reports filter timestamps by **Rome day**. PostgREST filters cannot express `(x at time zone 'Europe/Rome')::date`, and computing day bounds in TypeScript would duplicate the rule (CLAUDE.md rule 3).
- Totals must cover the whole filtered set, not the page.
- A set-returning RPC still supports PostgREST `.range()` and `count: 'exact'`, so paging stays server-side.
- The functions are `security invoker`: RLS applies as for any read, and `fn_report_guard` (from 0020) does the role and range check.

**D2 — Totals as window columns.**

- Each function adds `sum(x) over ()` (or `count(*) over ()`) columns, prefixed `total_`.
- The page reads them from the first row, and the export writes them as the last line.
- One round trip gives rows, count and totals. An empty page has no totals, and EC-5 shows only the count there.

**D3 — Expiry calendar in SQL.** Two branches in a `union all`:

- **Documents:** `v_vehicle_documents` where `is_current` and `expiry_date is not null`, with the level from the view.
- **Services:** `service_status` joined to `service_rules` for the service type, where `next_due_date is not null`, with `service_status.level`.

The filter is `due <= p_to and (due >= p_from or due < today_rome)`. `days_left` is `due - today_rome`. Today is `(now() at time zone tz)::date`, with tz from `fn_report_guard`.

**D4 — Report definitions, `features/reports/definitions/`.**

- **One file per report.** Each exports a `ReportDefinition`, server-only, with:
  - `slug`, `title` and `description` (from strings);
  - `rpc`, the function name;
  - `filters`: the report's own select filters, each `{ key, label, options, toArg }`;
  - `args(range, filters)`, which builds the RPC args;
  - `columns`: an ordered `{ key, header, kind, label?, href? }[]`. `kind` is one of `date | datetime | text | enum | eur | km | l100 | litres | qty | count | days | bool`, and `label` maps an enum value to its display text;
  - `totals`: a list of `{ column, from }`, where `from` names the `total_` column.
- **`registry.ts`** maps slug → definition.
- **`params.ts`** has `reportParamsFromSearch(def, searchParams, today)`. It reuses `rangeFromParams` with the report's default preset, parses own filters against their option lists (an unknown value is dropped), and clamps `page` to 1…1000.

**D5 — Future presets.**

- `features/reports/schema.ts` gains `next_30_days`, `next_90_days` and `next_180_days` (today → today + N).
- `rangeFromParams(params, today, defaultPreset = 'last_12_months', presets = PAST_PRESETS)`. The 008 callers are unchanged.
- `RangeFilter` takes a `presets` prop and a `keep` prop (the report's own filters to carry on navigation). A change of range drops `page`.

**D6 — Generic page, `app/app/reports/[slug]/page.tsx`.**

- `generateStaticParams` is not used; an unknown slug calls `notFound()`.
- It renders, in order: the title, `RangeFilter`, `ReportFilters`, `ExportButtons`, `ReportTable` and the pager.
- `ReportTable` is a server component. It formats each cell by `kind` with the 008 formatters plus `formatDate`, `formatRomeDateTime` and `formatQty`; null is "—".
- The static `vehicles/[id]` route keeps priority over `[slug]`, and `vehicles` is not a slug.

**D7 — Export route, `app/app/reports/[slug]/export/route.ts`.**

- `GET`: `requireRole(CONSOLE_ROLES)` (the proxy has already routed drivers), then parse the params with the same function, then call the RPC with `.range(0, 10_000)` and `count: 'exact'`.
  - If the count is over 10,000: 413 with text.
  - Otherwise: build a cell matrix with `toCells(def, rows)` and write it with `writeCsv` or `writeXlsx`.
- The response is `content-disposition: attachment; filename="fleet-<slug>-<from>_<to>.<ext>"`, with content types `text/csv; charset=utf-8` and `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- It runs on the Node runtime (the default).

**D8 — Writers, `features/reports/export/`.**

- **`cells.ts`, `toCells(def, rows)`.** Returns typed cells: `{ t: 'n', v: number } | { t: 'd', v: 'YYYY-MM-DD' } | { t: 'dt', v: ISO } | { t: 's', v: string } | null`.
  - Enums are mapped to labels, and booleans to Yes/No.
  - The header is the first row and the totals row is last.
- **`csv.ts`, `writeCsv(cells)`.** A pure string builder, as FR-11 describes.
  - `dt` is formatted in Rome with `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', … })`.
  - `escapeFormula(s)` is exported for the tests.
- **`xlsx.ts`, `writeXlsx(name, cells)`.**
  - Builds an AoA, with `d` → `Date.UTC(y, m - 1, d)` and `dt` → a Date at the Rome wall-clock time expressed as UTC (so Excel shows the local time). `s` passes through `escapeFormula`.
  - Then `XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })` and `XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })`.
  - Number formats: `yyyy-mm-dd` and `yyyy-mm-dd hh:mm` on date cells.
- **No parsing in production code.** Only the Vitest reads the buffer back.

**D9 — CSV separator.** It is a comma (FR-11). Italian Excel expects `;` and opens a comma CSV as one column. The XLSX file is the intended path for Excel users, and the export buttons label the CSV "CSV (for other tools)". No `sep=` line is written, because it breaks every non-Excel reader.

**D10 — Strings.** `strings.reports.lists.<slug>` holds the title, description, column headers and filter labels. Shared labels (Total, Export Excel, Export CSV, the too-many-rows note, No rows in this range) live in `strings.reports.list`.

## Data model changes

- **New functions (0021):** `fn_report_maintenance`, `fn_report_breakdowns`, `fn_report_trips`, `fn_report_fuel`, `fn_report_parts_usage` and `fn_report_expiry`. All are security invoker and stable. Execute is granted to authenticated only.
- **No table or data change.**
- **Reverse:** drop the six functions.

## File map

| File | Change |
|---|---|
| supabase/migrations/0021_list_report_functions.sql | new |
| supabase/tests/150_list_reports.sql | new |
| lib/database.types.ts | regenerated |
| lib/strings.ts | `reports.list`, `reports.lists.*`, future preset labels |
| features/reports/schema.ts, schema.test.ts | future presets, default-preset parameter |
| features/reports/components/range-filter.tsx | `presets`, `keep` props |
| features/reports/definitions/{maintenance,breakdowns,trips,fuel,parts-usage,expiry}.ts, types.ts, registry.ts, params.ts, params.test.ts | new |
| features/reports/export/cells.ts, csv.ts, csv.test.ts, xlsx.ts, xlsx.test.ts | new |
| features/reports/list-queries.ts | `reportPage(def, params)` and `reportAll(def, params)` |
| features/reports/components/report-table.tsx, report-filters.tsx, export-buttons.tsx, pager.tsx | new |
| app/app/reports/page.tsx | lists the six reports |
| app/app/reports/[slug]/page.tsx, app/app/reports/[slug]/export/route.ts | new |
| tests/e2e/reports.spec.ts | new |

## Risks

- **Wrong rows or totals:** mitigated by pgTAP fixtures in 2000 on their own vehicles, with hand-computed totals.
- **Export leaking rows:** the user's session and RLS, plus `security invoker`. No service role.
- **Formula injection:** escaping in one function, tested for every trigger.
- **The `xlsx` advisories** are in parsing. Production only writes, and the parse in the tests reads our own output.
- **Large exports:** the 10k cap. Each row is small, so memory stays under ~10 MB.

## Grounding sources

- BRD §7.7, "Each list can be filtered and exported to Excel or CSV", gives D4, D7 and D8.
- ARCHITECTURE §2, "Export | SheetJS | Excel and CSV export of reports", gives D8.
- ARCHITECTURE §6.2, "Dashboards and reports | Full | Full | Read | None", plus proposal decision 3 (export for the Editor) give D7.
- CLAUDE.md, "Critical business rules live in Postgres functions/triggers … UI never duplicates them", gives D1, D2 and D3.
- CLAUDE.md, "Never expose the service role key to the client", gives D7 (session only).
