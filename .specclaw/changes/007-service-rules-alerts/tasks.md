# Tasks: Service rules, the alert engine on a schedule, and the alerts inbox

**Change:** 007-service-rules-alerts
**Created:** 2026-12-15
**Total Tasks:** 7

## Summary

This change follows the same wave shape as 005 and 006:

- **Wave 1:** the SQL, its tests and a dry run.
- **Wave 2:** the live apply. It installs an extension and schedules a job, so it needs explicit approval.
- **Wave 3:** the server code, then the two UI areas in parallel.
- **Wave 4:** the e2e tests and the full gate.

## Tasks

### Wave 1 — SQL

- [ ] `T1` — Migration 0018: pg_cron and schedule, recalc clean-up, rule/settings/trip triggers, acknowledge RPC
  - Files: supabase/migrations/0018_alert_engine_schedule.sql
  - Estimate: medium
  - Kind: migration
  - Notes:
    - Follow design D1–D8.
    - The header gives the reverse SQL.
    - The cron schedule is the last statement.
- [ ] `T2` — pgTAP 130_alerts_engine.sql, then a dry run of every suite
  - Files: supabase/tests/130_alerts_engine.sql
  - Depends: T1
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-1, AC-2 and AC-4 … AC-9.
    - The dry run inlines 0018 in each suite (AC-10).
    - Afterwards, confirm pg_cron is still not installed live and no job exists.

### Wave 2 — Live apply (needs go-ahead)

- [ ] `T3` — Snapshot, apply 0018 live, snapshot, regenerate types
  - Files: lib/database.types.ts
  - Depends: T2
  - Estimate: small
  - Kind: migration
  - Notes:
    - Chain with `&&`, so a failed before-snapshot stops the apply.
    - Covers AC-3 and AC-16.
    - Run `npm run gen:types:remote` afterwards.

### Wave 3 — Server code, then UI

- [ ] `T4` — Schemas, actions, queries, roles, strings
  - Files: features/alerts/schema.ts, features/alerts/schema.test.ts, features/alerts/actions.ts, features/alerts/queries.ts, features/service-rules/schema.ts, features/service-rules/schema.test.ts, features/service-rules/actions.ts, features/service-rules/queries.ts, features/settings/schema.ts, features/settings/schema.test.ts, features/settings/actions.ts, features/settings/queries.ts, lib/auth.ts, lib/db.ts, lib/strings.ts
  - Depends: T3
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Covers AC-11.
    - Actions: authorizeRole → Zod → write → revalidatePath.
- [ ] `T5` — Alerts inbox, bell, vehicle Services section and acknowledging on the vehicle page
  - Files: app/app/alerts/page.tsx, features/alerts/components/alert-inbox.tsx, features/alerts/components/inbox-filters.tsx, features/alerts/components/select-all.tsx, features/alerts/components/ack-button.tsx, features/alerts/components/alerts-section.tsx, features/service-rules/components/services-section.tsx, app/app/vehicles/[id]/page.tsx, app/app/layout.tsx, components/nav/user-menu.tsx, components/nav/nav-config.ts
  - Depends: T4
  - Estimate: medium
  - Kind: impl
- [ ] `T6` — Settings page: rules table, rule form (new and edit), thresholds form
  - Files: app/app/settings/page.tsx, app/app/settings/rules/new/page.tsx, app/app/settings/rules/[id]/page.tsx, features/service-rules/components/rules-table.tsx, features/service-rules/components/rule-form.tsx, features/settings/components/thresholds-form.tsx
  - Depends: T4
  - Estimate: medium
  - Kind: impl

### Wave 4 — E2E and gate

- [ ] `T7` — Playwright alerts.spec.ts; full gate
  - Files: tests/e2e/alerts.spec.ts
  - Depends: T5, T6
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-12 … AC-15.
    - Gate: lint, tsc, Vitest, db:test, build, then e2e serially on a production server.
