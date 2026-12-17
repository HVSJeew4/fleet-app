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
| 001 | Foundation: schema, RLS, business rules, auth, shells | Done |
| 002 | Vehicles, documents, vehicle detail page | Done |
| 003 | Parts and the stock ledger | Done |
| 004 | Maintenance records | Done |
| 005 | Driver PWA: trips, refuels, offline outbox | Done |
| 006 | Issue reporting | Done |
| 007 | Service rules and the alert engine | Done |
| 008 | Dashboards and the vehicle report | Done |
| 009 | List reports and Excel/CSV export | Done |
| 010 | Excel import, users, demo polish, staging docs | In review |

Each change's proposal, spec, design and verify report are in
[`.specclaw/changes/`](.specclaw/changes/). The demo script is
[`docs/DEMO.md`](docs/DEMO.md).

### The database is live

Supabase project **Vehicle-Fleet-POC**, region **eu-west-1** (Ireland). The
client and the drivers are in Italy, so the personal data stays in the EU.

All 23 migrations (`0001` … `0023`) are applied, and the pgTAP suite passes
**451 of 451** assertions against it (`npm run db:test`). The checks change 001
started with still hold: a driver sees only the vehicle of their open trip and
their own trips, a deactivated profile is denied everything, and a lower
odometer reading raises an alert instead of lowering the vehicle.

Seeded with a year of plausible history: 50 vehicles, ~1,450 trips, ~2,900
refuels, 377 maintenance records, 63 issues, 151 documents.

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

## Deploy (staging)

Creating the Vercel project and pressing Deploy are left to whoever owns the
Vercel account; everything they need is here. The build is checked by
`npm run build` with production values (change 010, FR-25).

### Environment variables

| Name | Where to find it | Used by | Exposed to the browser |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project settings → API → Project URL | the app (`lib/env.ts`) | Yes, by design |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project settings → API → `anon` public key | the app (`lib/env.ts`) | Yes, by design; RLS protects the data |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project settings → API → `service_role` key | `lib/supabase/admin.ts` only (no current caller) | **Never.** Server only; bypasses RLS. Optional on Vercel today |
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access tokens | `scripts/*.mjs` (migrations, tests, types) | Not used by the app; never set it on Vercel |
| `SUPABASE_PROJECT_REF` | the project URL, `https://<ref>.supabase.co` | `scripts/*.mjs` | Not used by the app |
| `DEMO_PASSWORD` | whatever you passed to `npm run db:passwords` | Playwright only | Not used by the app |
| `PLAYWRIGHT_BASE_URL` | the URL under test; defaults to `http://localhost:3000` | Playwright only | Not used by the app |

On Vercel, set only the two `NEXT_PUBLIC_` variables (Production and Preview).
A test in `lib/no-service-role.test.ts` fails the build if the service-role key
is read anywhere but `lib/supabase/admin.ts`, or given a `NEXT_PUBLIC_` name.

### Vercel project settings

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Build command | `npm run build` |
| Install command | `npm ci` |
| Node.js version | 22.x (what CI uses; `package.json` requires 20 or later) |
| Function region | `fra1` (Frankfurt), next to the Supabase project in `eu-west-1`, and in the EU |

Then in Supabase → Authentication → URL configuration, add the Vercel URL to
**Site URL** and **Redirect URLs**, or sign-in redirects back to localhost.

### Migrations

Apply `supabase/migrations/` in file order, **before** deploying code that
needs them, and never edit a migration that has been applied:

```bash
supabase link --project-ref <ref>
supabase db push
```

Where Postgres is unreachable, apply each new file over the Management API
instead (`npm run db:apply -- supabase/migrations/00NN_name.sql`), then run
`npm run db:test` and `npm run gen:types:remote`. Each migration's header gives
its reverse SQL.

A staging project starts empty: apply every migration, then `supabase/seed.sql`
for the demo data, then `npm run db:passwords -- '<password>'`.

### SheetJS (`xlsx`)

`xlsx` comes from SheetJS's own CDN, pinned to `0.20.3` in `package.json`
(`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), because the npm
registry copy stopped at 0.18.5, which has two known advisories
(CVE-2023-30533, CVE-2024-22363). The import parses uploaded workbooks, so this
dependency matters.

- **Watch:** https://cdn.sheetjs.com (current version) and
  https://git.sheetjs.com/sheetjs/sheetjs/issues (advisories). `npm audit`
  does not cover CDN packages.
- **Upgrade:** change the version in both places in the URL, run
  `npm install`, check that the lockfile `integrity` matches a tarball you
  downloaded yourself (`curl -sL <url> | openssl dgst -sha512 -binary | base64`),
  then run `npm test` and `npx playwright test reports import`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright end-to-end journeys (needs `DEMO_PASSWORD`) |
| `npm run db:apply` | Apply SQL files over the Management API |
| `npm run db:test` | Run the pgTAP RLS suite |
| `npm run db:passwords` | Set the demo accounts' password |
| `npm run gen:types:remote` | Regenerate types from the live project |
| `npm run gen:types` | Regenerate database types from the live schema |
| `npm run sample:import` | Rebuild `docs/samples/import-sample.xlsx` from its JSON |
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
