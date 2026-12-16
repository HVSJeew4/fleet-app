# Spec: Fleet dashboard and vehicle report (step 6, part 1)

**Change:** 008-dashboards-reports
**Source:**

- proposal.md and its decisions;
- BRD §7.7 (fleet dashboard, vehicle detail report), §9 journey 4 and the §10 success measure;
- ARCHITECTURE §5.3 and §6.2.

## Definitions

- **Range:** `[from, to]`, both inclusive dates. The default is the first day of the month 11 months before today through today (decision 3). Each range-based figure counts a row by its own date:
  - maintenance: `date`;
  - issue: `reported_at`;
  - refuel: `at`;
  - trip: `end_at`, closed trips with a positive distance only (a mistyped odometer cannot subtract kilometres).
- **Breakdown:** an issue with severity `major` or `vehicle_stopped`. This matches `v_vehicle_summary`.
- **Planned / unplanned:** `record_type` `service` / `repair`.
- **Litres per 100 km:** from `v_trip_metrics` over the closed trips ending in the range that have both distance and fuel recorded. The formula is `sum(litres) × 100 / sum(distance)`, and it is null when there is no such trip. The fleet average uses the same formula over all vehicles.
- **Cost per km:** maintenance cost in the range ÷ distance driven in the range. It is null when the distance is 0.
- **Downtime days:** `downtime_end − downtime_start` in days, for maintenance records dated in the range.
- **Problem score** (top 10), ranked by:
  1. breakdowns in the range, descending;
  2. then unplanned (repair) cost in the range, descending;
  3. then registration.

  Vehicles with neither a breakdown nor a repair are excluded.

## Functional requirements

### Database

- **FR-1 — `fn_fleet_dashboard(p_from date, p_to date, p_vehicle_id uuid default null) returns jsonb`.**
  - It is `security invoker` and `stable`.
  - It raises 42501 unless the caller is an active owner, fleet_manager or editor (matrix §6.2: the driver gets none).
  - It raises 22023 when `p_from > p_to` or the span is longer than 5 years.
  - With `p_vehicle_id`, every range figure is limited to that vehicle. The fleet-average fuel figure stays fleet-wide, so the vehicle can be compared against it.
- **FR-2 — Document keys.**
  - `status`: the current vehicle counts by status (not range-based).
  - `alerts`: current open alerts. The service alerts (`service_due`) and the document alerts (`document_expiry`) are each split by level, and `other` holds the remaining types.
  - `totals`: for the range:
    - `maintenance_cost`, `fuel_cost`, `distance_km`, `litres`;
    - `litres_per_100km`, `cost_per_km`;
    - `breakdowns`, `downtime_days`.
  - `stock`: the current `value` and `low_items` (up to 10 parts below their minimum, worst ratio first: name, part number, quantity, minimum).
  - `months`: one entry per calendar month that overlaps the range, with zeros filled in:
    - `month` (YYYY-MM);
    - `maintenance_cost`, `fuel_cost`, `distance_km`;
    - `breakdowns`, `litres_per_100km`.
  - `vehicles`: one entry per vehicle with any activity in the range (or the one filtered vehicle):
    - `vehicle_id`, `registration_no`;
    - `maintenance_cost`, `repair_cost`, `distance_km`;
    - `litres_per_100km`, `cost_per_km`;
    - `breakdowns`, `downtime_days`.
  - `fleet_litres_per_100km`.
  - `by_category`: `[{category, cost, count}]` for every category with a record in the range, cost descending.
  - `by_type`: `{planned: {cost, count}, unplanned: {cost, count}}`.
  - `by_performer`: `{in_house, driver, external}`, each `{cost, count}`.
  - `top_problems`: up to 10 vehicles ranked by the problem score, each with `breakdowns`, `repair_cost`, `downtime_days` and `open_issues`. Open issues are counted now, not by range.
  - `range`: the effective `from` and `to`.
- **FR-3 — `fn_vehicle_timeline(p_vehicle_id uuid, p_from date, p_to date) returns table(at timestamptz, kind text, title text, detail text, amount numeric, ref_id uuid)`.**
  - Same role and range checks as FR-1.
  - Rows are ordered newest first and capped at 500.
  - Kinds:
    - `maintenance`: by date, with the record type and category; the amount is the total cost.
    - `issue`: by reported_at, with severity and status.
    - `trip`: closed trips, by end_at; the amount is the distance.
    - `refuel`: by at; the amount is the cost, and the detail holds the litres.
    - `document`: documents whose expiry date falls in the range.
    - `alert`: alerts raised in the range.

### Console

- **FR-4 — Range and vehicle filters.**
  - The URL holds `from`, `to` (YYYY-MM-DD) and `vehicle`.
  - Presets: this month, last 3 months, last 12 months (default) and year to date, plus custom dates.
  - An invalid or reversed range falls back to the default and never errors.
  - The parsing lives in one Zod schema (`features/reports/schema.ts`), which 009 reuses.
- **FR-5 — `/app/dashboard`** (owner, fleet_manager, editor) shows the following.
  - **KPI cards:**
    - vehicles Active, On trip, In maintenance and Broken down;
    - open alerts Upcoming, Due and Overdue (services and documents);
    - maintenance cost, fuel cost and distance for the range;
    - fleet litres per 100 km and cost per km;
    - stock value and the number of low-stock items.
  - **Charts:**
    - maintenance cost per month (line);
    - cost per vehicle (ranked horizontal bar, top 15);
    - cost by category (bar);
    - breakdowns per month (bar);
    - breakdowns per vehicle (ranked, top 15);
    - distance per month (bar);
    - litres per 100 km per vehicle (ranked bar with a fleet-average reference line);
    - fuel cost per month (line);
    - downtime per vehicle (ranked);
    - cost per km per vehicle (ranked);
    - planned vs unplanned (cost and count);
    - in-house vs driver vs external (cost and count).
  - **Tables:**
    - top 10 problem vehicles, each linked to its vehicle report;
    - low-stock items, linked to the part.
  - Every vehicle-axis bar links to `/app/vehicles/{id}` (journey 4).
  - With a vehicle filter, the per-vehicle rankings are replaced by a "Showing one vehicle" note, and the month charts show that vehicle.
- **FR-6 — Empty and failed states.**
  - A chart with no data in the range says "No data in this range" and never draws an empty axis as if the answer were zero.
  - If the dashboard query fails, the page shows the error card, never zeros.
  - A null figure (no distance, no fuel) renders as "—", never 0.
- **FR-7 — `/app/reports`** (owner, fleet_manager, editor) is the reports home. In 008 it offers the vehicle report: pick a vehicle and a range. It notes that list reports arrive in the next update.
- **FR-8 — `/app/reports/vehicles/[id]`** (same roles) shows:
  - a header (registration, make and model, status) and the range;
  - totals for the range: maintenance cost, distance, litres per 100 km against the fleet average, cost per km, breakdowns and downtime days;
  - a fuel trend (litres per 100 km per month) and cost per month;
  - upcoming services (the 007 Services section) and current documents with their expiry;
  - the event timeline (FR-3);
  - a Print button.

  Print CSS hides the nav and the header controls.
- **FR-9 — Nav.** Dashboard stays built, Reports becomes built, and the Maintenance and Parts items are marked built (fixing 003/004).
- **FR-10 — Formatting.** Money is shown as EUR (`€1,234`); distance as `km`; consumption to one decimal place as `l/100 km`. Months are shown as `Jan 2026`. All text comes from `lib/strings.ts`.

## Non-functional

- **NFR-1.** All figures are computed in SQL. The UI only formats them (CLAUDE.md rule 3).
- **NFR-2.** The dashboard makes one database round trip for its figures (FR-1). The page renders on the server; charts hydrate on the client from plain data.
- **NFR-3.** Charts use the `--chart-*` and `--status-*` tokens, and have no hex values in components. Light and dark themes both work.
- **NFR-4.** Checks:
  - lint, typecheck, Vitest;
  - db:test, every suite;
  - build;
  - Playwright on a production server, serially.
- **NFR-5.** No new dependency, and no data changes.

## Acceptance criteria

| AC | Criterion | Evidence |
|---|---|---|
| AC-1 | With fixture data, `fn_fleet_dashboard` returns the hand-computed totals: maintenance cost, fuel cost, distance, litres per 100 km, cost per km, breakdowns, downtime. | pgTAP 140 |
| AC-2 | `months` has one entry per month in the range, with zeros filled in, and its sums equal `totals`. | pgTAP 140 |
| AC-3 | The per-vehicle figures, `by_category`, `by_type` and `by_performer` match the fixtures. A vehicle with no distance has a null `cost_per_km` and a null `litres_per_100km`, not 0. | pgTAP 140 |
| AC-4 | `top_problems` order follows the problem score. A vehicle with no breakdown and no repair is absent. | pgTAP 140 |
| AC-5 | The vehicle filter limits the range figures to that vehicle, and `fleet_litres_per_100km` stays fleet-wide. | pgTAP 140 |
| AC-6 | Rows outside the range are excluded, and both ends are inclusive. | pgTAP 140 |
| AC-7 | A driver and anon get 42501. A reversed range, or one longer than 5 years, gets 22023. | pgTAP 140 |
| AC-8 | `fn_vehicle_timeline` returns that vehicle's events, of every kind, in the range, newest first, and nothing from another vehicle. A driver gets 42501. | pgTAP 140 |
| AC-9 | All earlier suites still pass with 0020. | db:test |
| AC-10 | The range schema covers: default is the last 12 months; presets resolve to the right dates; a reversed or invalid range falls back to the default; an invalid vehicle id is dropped. The formatters cover EUR, km, l/100 km with a null shown as "—", and month labels. | Vitest |
| AC-11 | E2E: the Owner opens the dashboard and sees KPI cards with figures and the cost-per-vehicle chart. They click the top problem vehicle and land on its page (journey 4). | Playwright |
| AC-12 | E2E: changing the preset to "This month" updates the URL and the range label. A vehicle filter shows the one-vehicle note. | Playwright |
| AC-13 | E2E: the vehicle report shows totals, the timeline with at least one event, services and documents. The Print button is present. | Playwright |
| AC-14 | E2E: Maintenance, Parts and Reports are live links in the nav. A driver opening `/app/dashboard` is sent to `/driver`. | Playwright |

## Edge cases

- **EC-1.** A range with no activity: all totals are 0 or null as defined, `vehicles` and `top_problems` are empty, and the charts show "No data in this range".
- **EC-2.** A trip that crosses the range start counts in the range only if its `end_at` falls inside it.
- **EC-3.** Maintenance with downtime but no end: excluded from downtime (as in `v_vehicle_summary`).
- **EC-4.** An inactive vehicle with activity in the range still appears in the rankings.
- **EC-5.** A deleted part or vehicle never appears: everything joins live rows.
- **EC-6.** Timezone: dates compare in Europe/Rome. Timestamps are converted with `at time zone 'Europe/Rome'` before taking the date or month.
