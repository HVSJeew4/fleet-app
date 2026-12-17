# Design: Service rules, the alert engine on a schedule, and the alerts inbox

**Change:** 007-service-rules-alerts

## Approach

The engine already exists in SQL (0004, 0010, 0014). This change adds four things to it:

- a scheduler;
- the three missing clear paths (FR-2, FR-3, FR-5);
- a safe acknowledge path;
- the screens to see and steer all of it.

One migration (`0018_alert_engine_schedule.sql`) holds every database change. The UI follows the patterns from 004 to 006:

- server components query under the caller's session;
- form actions do `authorizeRole` → Zod → write → `revalidatePath`;
- RLS and Postgres functions are the authority.

## Decisions

**D1 — One hourly job, gated in SQL.** `cron.schedule('fleet-hourly', '0 * * * *', 'select public.fn_run_scheduled_jobs()')`.

- `fn_run_scheduled_jobs(p_now timestamptz default now())` holds every timing rule, so pgTAP can test it with a fixed clock. Cron itself only says "every hour".
- Local time is `p_now at time zone coalesce(setting 'locale.timezone', 'Europe/Rome')`. A timezone that fails to resolve falls back to Europe/Rome via an exception block.
- **Catch-up thresholds** (25 h nightly, 8 days weekly): a missed hour (a paused project) is repaired within the hour after it resumes, rather than waiting a day.
- The job is scheduled with `cron.unschedule` first, if it already exists, so re-applying is idempotent.

**D2 — Last-run stamps live in `settings`.**

- Keys: `jobs.nightly_last_run` and `jobs.weekly_last_run`, with the value `to_jsonb(now()::text)`.
- No new table. The settings audit trigger already sets `updated_at`.
- The settings trigger of D5 ignores `jobs.*` keys.

**D3 — Inapplicable status rows are removed in `recalc_service_status`.**

- The loop collects the ids of the rules it applied into an array. After the loop, for every `service_status` row of the vehicle whose `service_rule_id` is not in that array, it:
  1. calls `fn_clear_alerts_for_source('service_due', 'service_status', id)`;
  2. deletes the row.
- `service_status` is a cache that recalc owns, and the `on delete cascade` from `service_rules` already deletes it. The cleared alert stays as history, so no alert row is deleted (AC-16).

**D4 — The `service_rules` trigger is row-level, AFTER insert/update/delete.**

- It recomputes the vehicles in `old` scope ∪ `new` scope: one vehicle when `vehicle_id` is set, else all non-inactive vehicles of that `vehicle_type`.
- On DELETE the trigger is BEFORE, so it can clear the alerts while the status rows still exist:
  - it clears via the status ids of that rule, then lets the cascade run;
  - recalc of the affected vehicles runs in a separate AFTER DELETE trigger, so an overridden type rule comes back.
- The function is security definer and does no role check: RLS already limits who can write `service_rules`.

**D5 — The `settings` trigger re-sweeps on `alert.*` writes.** It is AFTER insert or update, row-level, with `when (new.key like 'alert.%')`, and calls `fn_nightly_alert_sweep()`.

- With 50 trucks × 8 rules that is ~400 upserts, which is acceptable inside the FM's save.
- The trigger function is security definer because the sweep needs to write alerts.

**D6 — Stale-trip clear.** This is a new trigger `trips_clear_stale_alert`: AFTER UPDATE on `trips`, when the status changes to `closed`, it calls `fn_clear_alerts_for_source('open_trip_stale', 'trips', new.id)`.

**D7 — Acknowledge RPC replaces the update policies.**

- `fn_acknowledge_alerts(p_ids uuid[])` is security definer with `set search_path`.
- It checks `auth_is_active() and auth_role() in ('owner', 'fleet_manager', 'editor')`, else raises 42501.
- It updates only `acknowledged_by` and `acknowledged_at`, where `id = any(p_ids)`, `cleared_at is null` and `acknowledged_at is null`, and returns the row count.
- `revoke all … from public, anon`; `grant execute … to authenticated`.
- It drops `alerts_owner_ack`, `alerts_fm_ack` and `alerts_editor_ack`. With no update policy left, RLS denies every direct client update, which closes defect 3. The select policies are untouched.

**D8 — pg_cron install.**

- `create extension if not exists pg_cron with schema pg_catalog;` follows Supabase's documented form.
- If the Management API role cannot create it, the live apply stops at that statement, before anything else changes, because the whole file runs in one transaction. That would be reported, not worked around.
- **Dry run:** the suites run inside `begin … rollback`. The extension and `cron.schedule` are both transactional, so the dry run proves the install path without persisting.

**D9 — Settings mutability for the owner.** The existing RLS gives the owner select only on `settings` and `service_rules`, which matches matrix §6.2 "Read". The UI uses `RULE_WRITE_ROLES = ['fleet_manager']` and the actions call `authorizeRole(RULE_WRITE_ROLES)`. Both are defence in depth over RLS.

**D10 — Inbox query.**

- Supabase select on `alerts` with `vehicles(registration_no)`, filtered by the URL params.
- Ordered by `level desc` (the enum order puts expired/overdue first), then `created_at desc`. No new view is needed.
- The acknowledger's name comes from the existing `features/shared/user-names.ts` helper.
- The bell runs two head-only counts in the console layout: all open unacknowledged, and the urgent subset. They are passed as props to `UserMenu`, which turns the bell into a `Link`.

**D11 — Services section** queries `service_status` joined to `service_rules(service_type, interval_km, interval_months, vehicle_id)`, ordered by `level desc`, `next_due_date`. It lives in `features/service-rules/components/services-section.tsx` and is wrapped in Suspense on the vehicle page like the other sections.

**D12 — Acknowledge action.**

- `acknowledgeAlerts(formData)` takes `ids` (one or many hidden inputs), validates them as an array of UUIDs (1–200), and calls `rpc('fn_acknowledge_alerts')`.
- It revalidates `/app/alerts`, the vehicle page and the layout.
- It is used by the inbox (bulk form plus per-row form) and by the vehicle Alerts section.
- Bulk selection uses one `<form>` with checkboxes named `ids`. Select-all is a small client component.

## Data model changes

- **Extension:** `pg_cron`.
- **Functions:**
  - new: `fn_run_scheduled_jobs`, `fn_acknowledge_alerts`, `fn_service_rule_changed`, `fn_service_rule_deleting`, `fn_settings_changed`, `fn_clear_stale_trip_alert`;
  - replaced: `recalc_service_status`.
- **Triggers:** `service_rules_recalc` (after insert/update/delete), `service_rules_clear_before_delete`, `settings_alert_resweep`, `trips_clear_stale_alert`.
- **Policies dropped:** the three `alerts_*_ack`.
- **Cron job:** `fleet-hourly`.
- **No table or column changes.** The reverse SQL goes in the migration header.

## File map

| File | Change |
|---|---|
| supabase/migrations/0018_alert_engine_schedule.sql | new |
| supabase/tests/130_alerts_engine.sql | new |
| lib/database.types.ts | regenerated |
| lib/auth.ts | `RULE_WRITE_ROLES`, `SETTINGS_READ_ROLES` |
| lib/strings.ts | alerts, settings, services strings |
| lib/db.ts | `ServiceRuleRow`, `ServiceStatusRow`, `AlertRow` aliases |
| features/alerts/schema.ts, schema.test.ts | filter parsing, ack ids schema |
| features/alerts/actions.ts | `acknowledgeAlerts` |
| features/alerts/queries.ts | `alertInbox`, `bellCounts`, `lastChecked` |
| features/alerts/components/alert-inbox.tsx, inbox-filters.tsx, select-all.tsx, ack-button.tsx | new |
| features/alerts/components/alerts-section.tsx | ack button |
| features/service-rules/schema.ts, schema.test.ts | rule schema |
| features/service-rules/actions.ts, queries.ts | save rule, list rules, vehicle services |
| features/service-rules/components/rules-table.tsx, rule-form.tsx, services-section.tsx | new |
| features/settings/schema.ts, schema.test.ts, actions.ts, queries.ts | thresholds |
| features/settings/components/thresholds-form.tsx | new |
| app/app/alerts/page.tsx | new |
| app/app/settings/page.tsx, settings/rules/new/page.tsx, settings/rules/[id]/page.tsx | new |
| app/app/vehicles/[id]/page.tsx | Services section |
| app/app/layout.tsx, components/nav/user-menu.tsx, components/nav/nav-config.ts | bell and nav |
| tests/e2e/alerts.spec.ts | new |

## Risks

- **pg_cron might not install from the Management API role.** Mitigation (D8): it fails atomically, and we report it.
- **The settings re-sweep makes a threshold save take about a second.** Acceptable at this fleet size. Noted for scale.
- **E2E acknowledgements change live alert data**, setting the ack columns. This mirrors 006, where E2E records exist. Acknowledging is reversible by the next escalation, and it is not a deletion. The test acknowledges the lowest-ranked alert, filtered to `upcoming`, to keep the demo intact.
- **The E2E rule test** creates a vehicle-level rule (`e2e_check`) and deactivates it at the end. A `beforeAll` deactivates any leftover. The rule row stays, like the 006 "E2E " issues.

## Grounding sources

- ARCHITECTURE.md §7.1: "Nightly at 02:00 Europe/Rome: recalculate service levels for time-based rules, check document expiries, and create or upgrade alerts." and "Weekly: flag drivers with open trips older than 7 days." → D1.
- ARCHITECTURE.md §6.2: "Service rules and settings | Read | Read, write | Read | None" and "Alerts | Read, acknowledge | Read, acknowledge | Read, acknowledge | Read for the vehicle on their open trip" → D7, D9.
- BRD FR-ALR-07: "Users can acknowledge an alert. It clears automatically when the related service is logged or the document date is updated." → D7; clearing is unchanged.
- CLAUDE.md rule 3: "Critical business rules live in Postgres functions/triggers … UI never duplicates them." → D3–D6.
- 0007_rls.sql comment, "The _ack policies are update policies whose with check forbids changing anything but the acknowledgement columns", which the policy body does not implement → D7.
