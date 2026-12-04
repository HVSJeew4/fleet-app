# Fleet Maintenance System (POC)

Web app for managing maintenance of a ~50-truck long-haul fleet in Italy.

One place for every vehicle, service, repair, breakdown, trip log and spare
part; in-app alerts when a service or a document falls due; and dashboards that
answer "which trucks cost us the most, and why?".

- **Requirements:** [`docs/BRD.md`](docs/BRD.md)
- **Architecture:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Conventions for Claude Code:** [`CLAUDE.md`](CLAUDE.md)
- **Change log and specs:** [`.specclaw/`](.specclaw/)

The signed source PDFs are in [`docs/source/`](docs/source/).

## Status

| Change | Scope | State |
|---|---|---|
| 001 | Foundation: schema, RLS, business rules, auth, shells | **Done** — database live, AC-D1…AC-D6 pass |
| 002 | Vehicles, documents, vehicle detail page | Not started |
| 003 | Maintenance records, parts and stock | Not started |
| 004 | Driver PWA: trips, refuels, issues, offline outbox | Not started |
| 005 | Service rules, alert engine, scheduled jobs | Not started |
| 006 | Dashboards, reports, Excel export | Not started |
| 007 | Excel import, demo data, end-to-end tests | Not started |

### The database is live

Supabase project **Vehicle-Fleet-POC**, region **eu-west-1** (Ireland). The
client and the drivers are in Italy, so the personal data stays in the EU.

Everything that change 001 deferred has now run:

| Check | Result |
|---|---|
| Migrations applied (AC-D1) | 8 of 8 — 16 tables, 97 policies, 26 functions, 46 triggers, 4 views |
| RLS suite (AC-D2) | **67 of 67** pgTAP assertions pass |
| Role routing (AC-D3) | **7 of 7** Playwright tests pass |
| Driver isolation (AC-D4) | Pass — a driver sees 1 vehicle and only their own trips |
| Deactivated profile (AC-D5) | Pass — denied every operation, role notwithstanding |
| Odometer monotonicity (AC-D6) | Pass — a lower reading raises an alert, never lowers the vehicle |

Seeded with a year of plausible history: 50 vehicles, ~1,450 trips, ~2,900
refuels, 377 maintenance records, 63 issues, 150 documents — with four trucks
currently on the road and two off it.

Running the suites found four real defects, which is what they are for. They
are listed in
[`.specclaw/changes/001-foundation-auth-shell/verify-report.md`](.specclaw/changes/001-foundation-auth-shell/verify-report.md).

## Stack

Next.js (App Router) + TypeScript · Tailwind CSS + shadcn/ui · Recharts ·
TanStack Table and Query · React Hook Form + Zod · Supabase (Postgres, Auth,
RLS, pg_cron) · Serwist + Dexie for the driver PWA · Vitest + Playwright.

Package manager: **npm**. The architecture document specifies pnpm; the build
machine has neither pnpm nor corepack, and nothing in the stack depends on it
(change 001, proposal open question 2).

## Getting started

```bash
npm install
cp .env.example .env.local     # then fill in your Supabase project values
npm run dev                    # http://localhost:3000
```

Without a Supabase project you can still run everything that does not need one:

```bash
npm run lint
npm run typecheck
npm test
```

### Hosting

POC stage runs entirely on free tiers: a Supabase project in an **EU region**
(the client is in Italy; this is personal data under GDPR) and Vercel Hobby.

A free Supabase project **pauses after 7 days of inactivity** and stops
responding until it is restored from the dashboard — which is how a demo opens
to a dead app. `.github/workflows/keepalive.yml` pings it twice a week to
prevent that; add the `SUPABASE_URL` and `SUPABASE_ANON_KEY` repository secrets
to switch it on.

Revisit plan tiers before the client runs on this for real: Supabase Pro adds
daily backups and removes the pause, and Vercel Hobby is non-commercial only.

### Working with the database

On a machine that can reach Postgres, use the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push             # applies supabase/migrations/ in order
supabase db reset            # locally: migrations + supabase/seed.sql
supabase test db             # the RLS suite — AC-D2
npm run gen:types            # regenerates lib/database.types.ts from --local
```

**If Postgres is unreachable**, as it is on the original build machine — the
direct host resolves IPv6-only and times out, and both poolers drop the
connection — the same work goes over the Management API instead:

```bash
export SUPABASE_ACCESS_TOKEN=...   # from supabase.com/dashboard/account/tokens
export SUPABASE_PROJECT_REF=...

npm run db:apply -- supabase/migrations/0001_extensions_and_enums.sql
npm run db:apply -- supabase/seed.sql
npm run db:test                    # the pgTAP RLS suite
npm run gen:types:remote           # regenerates from the live project
```

These are a workaround for a network limit, not a replacement for the CLI.

`lib/database.types.ts` is **generated** — never edit it. Hand-written aliases
belong in [`lib/db.ts`](lib/db.ts), which is what application code imports.

### Demo accounts

`supabase/seed.sql` creates seven accounts and **no passwords** — a password in
a seed file is a password in the repository. Set one afterwards:

```bash
npm run db:passwords -- '<a password of your choosing>'
```

| Account | Role |
|---|---|
| `owner@demo.invalid` | owner |
| `manager@demo.invalid` | fleet_manager |
| `editor@demo.invalid` | editor |
| `driver1@demo.invalid` … `driver4@demo.invalid` | driver |

The end-to-end tests read that password from `DEMO_PASSWORD` and skip without
it, so CI with no secrets stays green:

```bash
DEMO_PASSWORD='...' npm run test:e2e
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright — role routing (AC-D3) |
| `npm run db:apply` | Apply SQL files over the Management API |
| `npm run db:test` | Run the pgTAP RLS suite |
| `npm run db:passwords` | Set the demo accounts' password |
| `npm run gen:types:remote` | Regenerate types from the live project |
| `npm run gen:types` | Regenerate database types from the live schema |
| `npm run format` | Prettier |

## Layout

```
app/(auth)/login       sign-in
app/app/*              console — owner, fleet manager, editor
app/driver/*           driver PWA
features/<module>/     components/ actions.ts queries.ts schema.ts
lib/domain/            pure business arithmetic, unit-tested
lib/supabase/          clients: server (RLS), client (anon), admin (server-only)
supabase/migrations/   schema, functions, triggers, RLS
supabase/tests/        RLS policy tests (pgTAP)
tests/e2e/             Playwright journeys
```

## How the rules are enforced

Critical rules — odometer monotonicity, service-due recalculation, stock
deduction, alert levels, vehicle status — live in **Postgres functions and
triggers**, so they hold whichever screen or future integration writes the data
(`docs/ARCHITECTURE.md` §7).

`lib/domain/` mirrors that arithmetic in TypeScript for display and for fast
unit tests. It is **not** a second enforcement point: no write path depends on
its result. Where the two disagree, the database is right.

Every table has row-level security with no catch-all policy, so an operation
with no matching policy is denied (`docs/ARCHITECTURE.md` §6.2–6.3).

## Process

This project follows SpecClaw, the BISTEC standard. Each change goes
proposal → approval → spec, design and tasks → build → verify → PR → archive.
Nothing is implemented before the proposal is approved and `spec.md`,
`design.md` and `tasks.md` exist.
