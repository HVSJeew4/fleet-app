# Fleet Maintenance System — Solution Architecture

**Scope:** detailed design for the POC, with extension points for Phase 2 (orders and allocation) and Phase 3 (GPS, notifications). Companion to `docs/BRD.md`.

> Markdown transcription of `docs/source/ARCHITECTURE.pdf`. The PDF remains the original.

---

## 1. Architecture Goals

- **One codebase, one developer:** everything in a single Next.js app so you and Claude Code work in one place.
- **Near-zero running cost** for the POC, with a clear upgrade path to paid tiers.
- **Security in the database, not only the UI:** every table is protected by Supabase Row Level Security (RLS) policies per role.
- **Offline-tolerant driver experience** for long highway routes.
- **GDPR-friendly:** all data stored in an EU region.
- **Designed to grow:** the data model already leaves room for orders, trips linked to orders, and telematics.

## 2. Technology Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Full-stack in one project; strong Claude Code support |
| UI | Tailwind CSS + shadcn/ui | Clean, consistent components without a designer |
| Charts | Recharts | Simple React charts for dashboards |
| Tables | TanStack Table | Sorting, filtering and pagination for large lists |
| Forms and validation | React Hook Form + Zod | One schema validates on client and server |
| Data fetching | TanStack Query | Caching, retries and offline mutation support |
| Backend | Supabase (Postgres, Auth, RLS, pg_cron) | Database, logins and scheduled jobs in one service |
| Offline storage | IndexedDB via Dexie | Queues driver submissions with no signal |
| PWA | Serwist (service worker for Next.js) | Installable driver app, offline shell |
| Hosting | Vercel (front end), Supabase EU region (data) | Automatic deploys from GitHub |
| Export | SheetJS | Excel and CSV export of reports |
| Testing | Vitest + Playwright | Unit tests for logic, end-to-end tests for key journeys |

## 3. High-Level Architecture

The system has three layers:

1. **Client:** one Next.js web app with three experiences selected by role. Manager and Editor get a desktop and tablet console. Owner gets a dashboard view. Driver gets a mobile PWA.
2. **Application layer:** Next.js server components and server actions handle reads and writes. Business rules such as stock deduction, alert reset and odometer validation run here or in Postgres functions.
3. **Data layer:** Supabase Postgres stores all data. Auth handles logins. RLS enforces who can see and change what. pg_cron runs the nightly alert job.

**Request flow:** browser → Next.js on Vercel → Supabase (EU) over HTTPS. Driver submissions made offline are stored in IndexedDB and replayed to the same server actions when the phone reconnects.

## 4. Application Modules

| Module | Responsibility | Main users |
|---|---|---|
| Auth and Users | Login, roles, user management, audit fields | All |
| Vehicles | Register, documents, status, vehicle detail page | Manager, Editor, Owner |
| Maintenance | Service and repair records, parts used, costs | Manager, Editor |
| Issues | Driver and manager issue reports, status workflow | Driver, Manager |
| Trips | Start and end logs, refuels, pre-trip check | Driver, Manager |
| Schedules and Alerts | Service rules, due calculation, document expiry, alert inbox | Manager, Owner, Driver (own vehicle) |
| Parts | Catalogue, stock in and out, low stock | Manager, Editor |
| Dashboards and Reports | Charts, list reports, exports | Owner, Manager |
| Settings | Thresholds, units, currency, categories | Manager |
| Data Import | One-time Excel import | Manager |

Each module is a feature folder holding its own pages, components, server actions, Zod schemas and queries, so Claude Code can build and test one module at a time.

## 5. Data Model

All tables use UUID primary keys and carry `created_at`, `created_by`, `updated_at` and `updated_by` for the audit trail. Money is stored as numeric with a currency setting (EUR by default). Distances are in km, fuel in litres.

### 5.1 Core Tables

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | id (= auth user id), full_name, role, phone, is_active | role: owner, fleet_manager, editor, driver |
| `vehicles` | id, registration_no, make, model, year, vin, engine_no, vehicle_type, fuel_type, tank_capacity_l, purchase_date, current_odometer_km, status, notes | status: active, on_trip, in_maintenance, broken_down, inactive |
| `vehicle_documents` | id, vehicle_id, doc_type, provider, reference_no, issue_date, expiry_date, notes | doc_type: insurance, road_tax, inspection, permit, other. Text only |
| `maintenance_records` | id, vehicle_id, issue_id (nullable), record_type, category, date, odometer_km, problem, work_done, fault_codes, performed_by, garage_name, garage_location, labour_hours, labour_cost, parts_cost, total_cost, downtime_start, downtime_end, notes | record_type: service, repair. performed_by: in_house, driver, external |
| `maintenance_parts` | id, maintenance_record_id, part_id, quantity, unit_cost | Inserting a row deducts stock |
| `issues` | id, vehicle_id, trip_id (nullable), reported_by, reported_at, location_text, odometer_km, category, severity, description, fixed_by_driver, driver_fix_notes, driver_cost, status | severity: minor, major, vehicle_stopped. status: reported, acknowledged, in_progress, resolved |
| `trips` | id, vehicle_id, driver_id, start_at, start_odometer_km, start_fuel_level, end_at, end_odometer_km, end_fuel_level, remarks, status, order_id (nullable, Phase 2) | status: open, closed. Distance and fuel used are computed |
| `trip_checks` | id, trip_id, item, result, comment | item: tyres, lights, oil, brakes, warning_lights. result: ok, not_ok |
| `refuels` | id, trip_id, vehicle_id, at, odometer_km, litres, cost, location_text | Feeds consumption reports |
| `service_rules` | id, vehicle_id (nullable), vehicle_type (nullable), service_type, interval_km, interval_months, is_active | A vehicle-level rule overrides a type-level rule |
| `service_status` | id, vehicle_id, service_rule_id, last_done_date, last_done_km, next_due_date, next_due_km, level | level: ok, upcoming, due, overdue. Kept up to date by functions |
| `alerts` | id, alert_type, vehicle_id, source_table, source_id, level, title, message, created_at, acknowledged_by, acknowledged_at, cleared_at | One open alert per source at a time |
| `parts` | id, name, part_no, category, unit, unit_cost, supplier, qty_in_stock, min_stock, compatible_vehicle_types | |
| `stock_movements` | id, part_id, movement_type, quantity, unit_cost, reason, maintenance_record_id (nullable), at | movement_type: in, out, adjust |
| `settings` | key, value (jsonb) | Thresholds, currency, units, categories |
| `audit_log` | id, table_name, row_id, action, changed_by, changed_at, old_data, new_data | Written by a trigger on key tables |

### 5.2 Relationships

- A vehicle has many documents, maintenance records, issues, trips, refuels and service statuses.
- A trip belongs to one vehicle and one driver, and has many checks, refuels and issues.
- An issue can be closed by one maintenance record, which links back through `issue_id`.
- A maintenance record has many parts used. Each part has many stock movements.

### 5.3 Database Views for Reporting

- `v_trip_metrics`: distance, fuel used and litres per 100 km per trip.
- `v_vehicle_costs_monthly`: maintenance cost per vehicle per month, by category.
- `v_vehicle_summary`: total cost, km, cost per km, breakdowns, downtime days and open alerts per vehicle.
- `v_fleet_kpis`: fleet-wide totals for the dashboard header.

Dashboards read from these views, so chart code stays simple and the logic lives in one place.

### 5.4 Extension Points

- **Phase 2** adds `customers`, `orders` and `allocations` tables. `trips.order_id` is already in place to link them.
- **Phase 3** adds `telematics_readings` (vehicle_id, at, odometer, gps, source). The same odometer logic accepts readings from either drivers or devices.

## 6. Security and Access Control

### 6.1 Authentication

- Supabase Auth with email and password. There is no public sign-up: only Owner and Fleet Manager create users, through a server action that uses the service role key on the server only.
- Sessions use secure HTTP-only cookies via `@supabase/ssr`. Next.js middleware redirects users by role: drivers to `/driver`, everyone else to `/app`.
- Password reset by email link. Inactive users are blocked at login and by RLS.

### 6.2 Role Permissions

| Resource | Owner | Fleet Manager | Editor | Driver |
|---|---|---|---|---|
| Vehicles and documents | Read, write | Read, write, delete | Read, write | Read (basic info, active vehicles) |
| Maintenance records | Read | Read, write, delete | Read, write | None |
| Issues | Read | Read, write | Read, write | Create; read own |
| Trips, checks, refuels | Read | Read, correct | Read | Create and update own open trip; read own |
| Service rules and settings | Read | Read, write | Read | None |
| Alerts | Read, acknowledge | Read, acknowledge | Read, acknowledge | Read for the vehicle on their open trip |
| Parts and stock | Read | Read, write | Read, write | None |
| Users | Manage | Manage (not Owner) | None | None |
| Dashboards and reports | Full | Full | Read | None |

### 6.3 Row Level Security

- RLS is enabled on every table. A helper SQL function `auth_role()` reads the caller's role from `profiles`.
- Each table has one policy per action, written from the matrix above. For example, a driver can insert into `trips` only where `driver_id = auth.uid()`, and update only their own open trip.
- Every policy gets an automated test: one SQL test per role per table, run in CI.

### 6.4 Other Controls

- All input validated with Zod on the server, even when it was validated in the browser.
- Secrets live in Vercel environment variables. The service role key is never sent to the browser.
- Security headers and HTTPS everywhere, which Vercel provides by default.
- GDPR: EU-region Supabase project, a privacy notice for drivers, data export on request, and soft delete for people records.

## 7. Core Business Logic

Critical rules live in Postgres functions and triggers, so they hold true whichever screen or future integration writes the data.

| Rule | Implementation |
|---|---|
| Odometer can't go backwards | Trigger on `trips` and `refuels`: if a reading is lower than the vehicle's last reading, save it but raise a data-quality alert |
| Update current odometer | On trip close, set `vehicles.current_odometer_km` to the higher of the stored and new values |
| Recalculate service due | Function `recalc_service_status(vehicle_id)` runs after a trip closes or a service is logged. Next due = last done + interval, by km and by months, whichever comes first |
| Alert levels | Upcoming within 2,000 km or 30 days; Due when reached; Overdue when passed. Thresholds read from `settings` |
| Stock deduction | Trigger on `maintenance_parts` insert creates an `out` stock movement and reduces `qty_in_stock`; low stock raises an alert |
| Issue to repair link | Saving a maintenance record with `issue_id` sets that issue to resolved |
| Vehicle status | Major or vehicle-stopped issue sets status to broken_down; an open trip sets on_trip; resolving returns it to on_trip or active |
| Fuel anomaly | On trip close, if litres per 100 km is more than 20% above that vehicle's 90-day average, raise an alert |
| Alert clearing | Alerts clear when their source is fixed: service logged, document date updated, or stock refilled |

### 7.1 Scheduled Jobs (pg_cron)

- **Nightly at 02:00 Europe/Rome:** recalculate service levels for time-based rules, check document expiries, and create or upgrade alerts.
- **Weekly:** flag drivers with open trips older than 7 days, which usually means a missing end-of-trip log.

## 8. Driver PWA and Offline Design

- The web app manifest and a Serwist service worker make `/driver` installable from Chrome (Android) or Safari (iOS: Share, then Add to Home Screen).
- The service worker caches the app shell and the driver's vehicle list, so screens open with no signal.
- Every driver form (start trip, check, refuel, issue, end trip) is saved first to an IndexedDB outbox with a client-generated UUID and timestamp.
- A sync worker sends queued items in order when the phone is back online. Server actions upsert by that UUID, so a retry never creates duplicates.
- The UI always shows sync state: Saved on phone, Sending, or Synced. Failed items stay in the outbox with a retry button.
- **Conflicts:** the server keeps the first closed version of a trip. Later edits by a driver go to the manager as a correction request instead of overwriting.
- Phase 3 adds Web Push notifications through the same service worker.

## 9. UI and UX Design

### 9.1 Design Principles

- **Console (Manager, Editor, Owner):** information-dense, with a left sidebar, data tables with filters, and a vehicle detail page as the hub.
- **Driver app:** one task per screen, big touch targets (at least 48 px), numeric keypads for readings, dropdowns instead of typing, and high contrast for sunlight.
- One consistent design system from shadcn/ui and Tailwind tokens: one primary colour, status colours (green ok, amber upcoming or due, red overdue or broken), and light and dark mode.
- **Accessibility:** WCAG AA contrast, keyboard navigation in the console, labelled form fields.

### 9.2 Screen Map

| Area | Screens |
|---|---|
| Console | Dashboard; Vehicles list; Vehicle detail (tabs: Overview, Maintenance, Issues, Trips and Fuel, Services, Documents, Parts used); Maintenance list and form; Issues board (by status); Trips and fuel log; Alerts inbox; Parts and stock; Reports; Users; Settings; Excel import |
| Owner | Same console with a dashboard-first home and read-only forms |
| Driver | Home (current vehicle, active warnings, big action buttons); Start trip with pre-trip check; Log refuel; Report issue; End trip; My history; Outbox and sync status |

### 9.3 Dashboard Layout

- **Top row:** KPI cards for fleet status counts, open alerts, cost this month and cost per km.
- **Middle:** monthly maintenance cost trend, cost by category, and a ranked bar chart of cost per vehicle.
- **Bottom:** top 10 problem vehicles, fuel consumption against the fleet average, and upcoming services and expiries.
- Every chart opens a filtered list on click.

## 10. Project Structure

```
fleet-maintenance/
  app/
    (auth)/login/
    app/                  # console (owner, manager, editor)
      dashboard/ vehicles/ maintenance/ issues/
      trips/ alerts/ parts/ reports/ users/ settings/ import/
    driver/               # PWA screens
    api/                  # export endpoints
  features/
    vehicles/ maintenance/ issues/ trips/ alerts/
    parts/ reports/ users/ settings/
      each: components/ actions.ts queries.ts schema.ts
  components/ui/          # shadcn/ui
  lib/                    # supabase clients, auth helpers, utils
  offline/                # Dexie db, outbox, sync worker
  supabase/
    migrations/           # SQL: tables, RLS, functions, triggers, cron
    seed.sql              # demo fleet data
    tests/                # RLS and function tests
  tests/e2e/              # Playwright journeys
  CLAUDE.md               # conventions for Claude Code
```

`CLAUDE.md` records the conventions Claude Code must follow: feature-folder layout, Zod schemas shared by forms and actions, all schema changes through migrations, RLS on every new table, and tests with every feature.

## 11. Environments and Deployment

| Environment | Front end | Database | Purpose |
|---|---|---|---|
| Local | `next dev` | Supabase CLI local stack (Docker) | Daily development with Claude Code |
| Preview | Vercel preview per pull request | Supabase staging project (EU) | Testing and client demos |
| Production | Vercel production | Supabase production project (EU) | Live use by the client |

- GitHub repository with a protected `main` branch. Each change goes through a pull request.
- GitHub Actions run lint, type-check, Vitest, RLS tests and Playwright on each pull request.
- Database migrations are applied with the Supabase CLI: staging first, then production.
- Backups: daily on Supabase Pro. On the free tier, a weekly `pg_dump` GitHub Action stores a backup.
- Monitoring: Vercel Analytics and Supabase logs; Sentry free tier for error tracking.

## 12. Testing Strategy

- **Unit tests (Vitest):** due-date maths, fuel consumption, validation schemas.
- **Database tests:** RLS policies per role, triggers for stock, odometer and alerts.
- **End-to-end tests (Playwright):** the four BRD journeys (mid-trip breakdown, minor driver fix, routine service, owner review), plus offline submit and sync.
- **Seed data:** a demo fleet of 50 Italian trucks with 12 months of trips, repairs and fuel, so dashboards look real in the demo.

## 13. Running Cost Estimate

| Stage | Vercel | Supabase | Other | Approx. monthly |
|---|---|---|---|---|
| POC and demo | Hobby (free) | Free | Sentry free, domain about $1 | About $0 to $1 |
| Live client use | Pro, about $20 | Pro, about $25 | Domain | About $45 to $50 |

Prices are approximate and should be confirmed on the vendors' sites before quoting the client. The free Supabase tier pauses idle projects, and Vercel Hobby is for non-commercial use, so move to paid tiers when the client starts real use.

## 14. Architecture Risks and Mitigations

| Risk | Mitigation |
|---|---|
| iOS PWA limits on storage and background sync | Sync on app open and on reconnect, not in the background; keep the outbox small |
| RLS mistakes expose data | Policy tests per role in CI; deny by default |
| Logic duplicated between UI and database | Critical rules only in Postgres functions; UI shows results |
| Free tier pauses during the demo period | Weekly keep-alive ping, or upgrade before handover |
| Single developer | Clear CLAUDE.md, migrations as code, tests, and small pull requests |

## 15. Build Plan

1. **Foundation:** repo, Next.js, Tailwind, shadcn/ui, Supabase local, auth, roles, layouts, CI.
2. **Vehicles and documents**, plus the vehicle detail page.
3. **Maintenance records, parts and stock.**
4. **Driver PWA:** trips, checks, refuels, issues, offline outbox.
5. **Service rules, alert engine and pg_cron jobs, alerts inbox.**
6. **Dashboards, reports and Excel or CSV export.**
7. **Excel import, demo seed data, polish, end-to-end tests, staging demo.**

Each step ends with a working, demo-able build, so progress can be shown to the client along the way.
