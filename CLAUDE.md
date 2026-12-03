# CLAUDE.md — Fleet Maintenance System

## Project

Web app for managing maintenance of a ~50-truck long-haul fleet in Italy.

POC scope: vehicles, documents, maintenance, issues, driver trips and refuels,
service rules and alerts, spare parts, dashboards, reports, users.

Out of scope for now: orders, allocation, GPS, email/SMS, attachments.

Source of truth: `docs/BRD.md` and `docs/ARCHITECTURE.md`. Read them before large changes.
The signed PDFs are in `docs/source/`.

## Stack

- Next.js (App Router) + TypeScript (strict)
- Tailwind CSS + shadcn/ui, Recharts, TanStack Table, TanStack Query
- React Hook Form + Zod
- Supabase: Postgres, Auth, RLS, pg_cron (EU region)
- Serwist (PWA), Dexie (IndexedDB outbox)
- Vitest, Playwright, SheetJS
- Package manager: pnpm

## Commands

- `pnpm dev` — run app locally
- `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm test:e2e`
- `supabase start` — local database
- `supabase migration new <name>` — new migration
- `supabase db reset` — reapply migrations + seed
- `supabase test db` — run RLS and function tests
- `pnpm gen:types` — regenerate `lib/database.types.ts` after schema changes

## Folder layout

- `app/(auth)` login; `app/app/*` console; `app/driver/*` PWA
- `features/<module>/` with `components/`, `actions.ts`, `queries.ts`, `schema.ts`
- `components/ui/` shadcn only; `lib/` supabase clients, auth, utils
- `offline/` Dexie db, outbox, sync worker
- `supabase/migrations`, `supabase/seed.sql`, `supabase/tests`
- `tests/e2e` Playwright

## Roles

`owner`, `fleet_manager`, `editor`, `driver`. Permissions follow the matrix in
ARCHITECTURE.md section 6.2. **Deny by default.**

## Rules — always

1. Every schema change goes in a new migration. Never edit applied migrations.
2. Every new table: UUID PK, `created_at`/`created_by`, `updated_at`/`updated_by`, RLS enabled,
   policies per role, and a test in `supabase/tests`.
3. Critical business rules live in Postgres functions/triggers
   (odometer, service due, stock, alerts, vehicle status). UI never duplicates them.
4. One Zod schema per form in `schema.ts`, used by the form AND the server action.
5. Writes go through server actions; validate with Zod on the server.
6. Never expose the service role key to the client. Use it only in server code.
7. Driver writes go through the offline outbox with a client UUID;
   server actions must upsert by that UUID (idempotent).
8. Units: km, litres, EUR by default; read thresholds from the `settings` table.
9. Regenerate types after schema changes; no `any`.
10. Add or update tests with every feature. All checks must pass before done.

## UI rules

- Use shadcn/ui components and Tailwind tokens; no custom colour hex in components.
- Status colours: green ok, amber upcoming/due, red overdue/broken.
- Console: dense tables, filters, vehicle detail page as the hub.
- Driver: one task per screen, min 48px targets, numeric inputs for readings,
  dropdowns over typing, always show sync state.
- All text in English, kept in one place so translation can be added later.

## Working style

- Build one module at a time following ARCHITECTURE.md section 15.
- Before coding, state a short plan; keep pull requests small.
- Ask before adding a new dependency or changing the data model.
- Never delete data or reset a remote database.
- When unsure about a requirement, check the BRD, then ask.

## Process (BISTEC standard)

This project follows SpecClaw. Any change beyond a bug fix, config tweak or small
refactor goes through the lifecycle: `/specclaw:status` → `/specclaw:propose` →
developer approval → `/specclaw:plan` → `/specclaw:build` → `/specclaw:verify` →
`/specclaw:pr` → `/specclaw:archive` after merge.

Do not implement until the proposal is approved and `spec.md`, `design.md` and
`tasks.md` exist for the change.
