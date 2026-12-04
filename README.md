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
| 001 | Foundation: schema, RLS, business rules, auth, shells | Built; partly verified — see below |
| 002 | Vehicles, documents, vehicle detail page | Not started |
| 003 | Maintenance records, parts and stock | Not started |
| 004 | Driver PWA: trips, refuels, issues, offline outbox | Not started |
| 005 | Service rules, alert engine, scheduled jobs | Not started |
| 006 | Dashboards, reports, Excel export | Not started |
| 007 | Excel import, demo data, end-to-end tests | Not started |

### No database is provisioned yet

Change 001 was built on a machine with Node and npm but no Docker, no Supabase
CLI and no `gh`. The full schema, the row-level security policies and the
Postgres business rules are written as migrations under `supabase/migrations/`,
and the RLS test suite is written under `supabase/tests/` — but **none of them
has been executed**.

What that means in practice:

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass today.
- `npm run dev` needs a Supabase project to sign in against.
- The RLS policies are **unverified**. They are the highest-risk part of the
  change, and they are the first thing to run once a project exists.

The acceptance criteria that cannot yet run are enumerated as **AC-D1 … AC-D6**
in [`.specclaw/changes/001-foundation-auth-shell/spec.md`](.specclaw/changes/001-foundation-auth-shell/spec.md).
They are the entry gate for change 002.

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

### Setting up the database

Once you have a Supabase project in an **EU region** (the client is in Italy;
the data is personal data under GDPR):

```bash
npm i -g supabase            # or use npx
supabase link --project-ref <your-project-ref>
supabase db push             # applies supabase/migrations/ in order
supabase db reset            # locally: migrations + supabase/seed.sql
supabase test db             # the RLS suite — this is AC-D2
npm run gen:types            # regenerates lib/database.types.ts
```

`lib/database.types.ts` is currently **hand-written**. Regenerate it the moment
a project exists, and delete the notice at the top of the file.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright (no specs until change 002) |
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
