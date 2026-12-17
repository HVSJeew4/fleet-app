# Design: Fleet dashboard and vehicle report (step 6, part 1)

**Change:** 008-dashboards-reports

## Approach

Two read-only SQL functions compute every figure. The pages are server components that call them through the caller's session, format the result, and hand plain arrays to small client chart components (Recharts). No new tables, views or dependencies are added. The range filter is a shared module that 009's list reports reuse.

## Decisions

**D1 — Functions, not more views.** Views cannot take a date range. ARCHITECTURE §5.3 wants "the logic lives in one place", so parameterised `security invoker` functions keep that while honouring "Every chart filters by date range" (BRD §7.7). The 0006 views stay as they are: the vehicle list and the detail header use them.

**D2 — One jsonb document per dashboard load.** `fn_fleet_dashboard` builds the whole document (spec FR-2) in one statement, with CTEs per source:

- `m`: maintenance in the range;
- `i`: breakdowns in the range;
- `t`: closed trips ending in the range, from `v_trip_metrics`;
- `r`: refuels in the range;
- `cal`: one row per month from `generate_series`.

Fifteen separate queries would mean fifteen chances for the ranges to disagree.

**D3 — Role check inside the invoker function.**

- RLS alone would hand a driver a dashboard of their own trips.
- The function therefore checks `auth_is_active() and auth_role() in ('owner', 'fleet_manager', 'editor')` and raises 42501 otherwise.
- Execute is revoked from public and anon and granted to authenticated.

**D4 — Rome dates.**

- `maintenance_records.date` is already a date.
- Timestamps (`reported_at`, `at`, `end_at`, `created_at`) become dates with `(x at time zone 'Europe/Rome')::date`.
- The constant is read from `settings` `locale.timezone`, with the 007 fallback pattern.

**D5 — Fuel consumption from trips.**

- Litres per 100 km uses `v_trip_metrics` rows whose `litres_per_100km` is not null, aggregated as `sum(litres_refuelled) × 100 / sum(distance_km)`.
- Litres and distance therefore come from the same trips. Combining refuels by `at` with trips by `end_at` would mismatch at the range edges.
- Fuel **cost** per month uses refuels by `at`, because that is when the money was spent.

**D6 — Shared range module, `features/reports/`.**

- **`schema.ts`:**
  - `RANGE_PRESETS` and `rangeFromParams(searchParams, today)` give `{from, to, preset, vehicle?}`;
  - `today` is a parameter, so it is testable;
  - "Today" on the server is computed in Europe/Rome.
- **`format.ts`:** `formatEur`, `formatKm`, `formatL100`, `formatMonth` and `formatCount`. Null → "—". Each uses `Intl.NumberFormat('en-GB')`.
- **`components/range-filter.tsx`:** a client component with preset buttons, two date inputs, an Apply button, a vehicle select, and `router.push`.

**D7 — Charts.**

- `features/dashboard/components/charts.tsx` exports three client components:
  - `MonthTrend` (line or bar over months);
  - `RankedBars` (horizontal bars by vehicle, optional reference line, clickable to `/app/vehicles/{id}`);
  - `ShareBars` (category, planned and performer splits).
- Each takes `{data, valueKey, format}` plus a title. With an empty array each renders the "No data in this range" state.
- Colours come from `var(--chart-N)`. Single-series charts use `--chart-1`, and the fleet-average reference line uses `--status-upcoming`.
- Following the dataviz skill: no gridline clutter; formatted axis ticks; tooltips with formatted values; and no 3D, pie or donut charts. Shares are bars, which are easier to compare.

**D8 — Dashboard data flow.**

- `features/dashboard/queries.ts`: `fleetDashboard(range)` calls the RPC, validates the jsonb shape with a Zod schema (`features/dashboard/schema.ts`), and returns a typed object.
- A shape mismatch throws, and the page shows the error card (FR-6), never zeros.

**D9 — Vehicle report.**

- **Totals and month series:** `fn_fleet_dashboard` with `p_vehicle_id`, the same function and the same definitions.
- **Timeline:** `fn_vehicle_timeline`.
- **Services:** reuses the 007 `ServicesSection`.
- **Documents:** reuses `listVehicleDocuments` and `DocumentList` in read-only mode.
- **Print:** a `PrintButton` client component (`window.print()`), plus `print:hidden` on the sidebar, header and filters.

**D10 — Nav fix.** In `nav-config.ts`, Maintenance, Parts and Reports become `built: true`. Their routes exist, so the typed `Route` union accepts them.

## Data model changes

- **New functions:** `fn_fleet_dashboard(date, date, uuid)` and `fn_vehicle_timeline(uuid, date, date)`. Both are security invoker and stable. Execute is granted to authenticated only.
- **No other changes.**
- **Reverse:** `drop function` both.

## File map

| File | Change |
|---|---|
| supabase/migrations/0020_dashboard_functions.sql | new |
| supabase/tests/140_dashboard.sql | new |
| lib/database.types.ts | regenerated |
| lib/strings.ts | dashboard, reports strings; date presets |
| features/reports/schema.ts, schema.test.ts, format.ts, format.test.ts | new |
| features/reports/components/range-filter.tsx | new |
| features/dashboard/schema.ts, queries.ts | new |
| features/dashboard/components/charts.tsx, kpi-cards.tsx, problem-table.tsx, low-stock-table.tsx | new |
| features/reports/queries.ts | `vehicleTimeline` |
| features/reports/components/timeline.tsx, print-button.tsx | new |
| app/app/dashboard/page.tsx | replace placeholder |
| app/app/reports/page.tsx, app/app/reports/vehicles/[id]/page.tsx | new |
| app/app/layout.tsx | `print:hidden` on chrome |
| components/nav/nav-config.ts | built flags |
| tests/e2e/dashboard.spec.ts | new |

## Risks

- **Wrong figures:** mitigated by pgTAP fixtures with hand-computed numbers for every metric (AC-1 … AC-6). The fixtures use their own vehicles and a range in the year 2000, so live data never leaks into the asserted numbers.
- **jsonb drift between SQL and TS:** the Zod parse in `queries.ts` fails loudly.
- **Recharts on the server:** charts are client components only, and the page passes serialisable data.

## Grounding sources

- BRD §7.7, "Every chart filters by date range, and by vehicle where relevant", gives D1 and D6.
- BRD §9 journey 4, "sees cost per vehicle and the top problem trucks, and opens a vehicle page to see why", gives D7's clickable bars and the problem table.
- ARCHITECTURE §5.3, "Dashboards read from these views, so chart code stays simple and the logic lives in one place", gives D1 and D2.
- ARCHITECTURE §6.2, "Dashboards and reports | Full | Full | Read | None", gives D3.
- CLAUDE.md UI rules: "Status colours: green ok, amber upcoming/due, red overdue/broken" and "no custom colour hex in components" give D7.
