# Verify Report: Foundation — app shell, database schema, auth and roles

**Change:** 001-foundation-auth-shell
**Verified:** 2026-12-04
**Verdict:** ⚠️ **PASSED WITH DEFERRED CRITERIA**

Everything that can be executed on this machine passes. Six acceptance criteria
cannot be executed at all, because no Postgres exists here. They are listed in
full below rather than summarised, because the largest and riskiest part of this
change — row-level security — is among them.

---

## Commands run

| Gate | Command | Result |
|---|---|---|
| Lint | `npm run lint` | ✅ 0 errors, 0 warnings |
| Typecheck | `npm run typecheck` | ✅ 0 errors |
| Unit tests | `npm test` | ✅ 80 passed, 4 files, 0 failed |
| Build | `npm run build` | ✅ Compiled, 0 warnings, 5 routes + proxy |
| E2E config | `npx playwright test --list` | ✅ Config loads, 0 specs (expected) |
| RLS tests | `supabase test db` | ⛔ **Not run** — no database |
| Migrations | `supabase db reset` | ⛔ **Not run** — no database |

Build output:

```
Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /app/dashboard
├ ƒ /driver
└ ƒ /login
ƒ Proxy (Middleware)
```

---

## Acceptance criteria — verifiable set

| # | Criterion | Result | Evidence |
|---|---|---|---|
| AC-1 | `npm run build` — no errors, no warnings | ✅ | Clean after migrating `middleware.ts` → `proxy.ts` for the Next 16 convention |
| AC-2 | `npm run typecheck` — zero errors | ✅ | — |
| AC-3 | `npm run lint` — zero errors and warnings | ✅ | — |
| AC-4 | `npm test` passes, every `lib/domain/` function covered | ✅ | 80 tests across 4 files |
| AC-5 | `npx playwright test --list` loads and exits 0 | ✅ | "Total: 0 tests in 0 files" — config valid, no specs yet |
| AC-6 | Every migration parses as valid PostgreSQL | ⚠️ **Partial** | See "Honest gaps" below |
| AC-7 | 16 tables with UUID PK, audit columns, RLS enabled | ✅ | Counted below |
| AC-8 | 14 enums created before first use | ✅ | All in `0001_extensions_and_enums.sql`, the first migration |
| AC-9 | Every §7 rule maps to a function or trigger | ✅ | Checklist in `design.md`; 11 of 11 mapped |
| AC-10 | Every §6.2 matrix cell maps to a policy | ✅ | Checklist in `design.md`; 0 unmapped cells |
| AC-11 | No service-role key in a client module | ✅ | Only `lib/supabase/admin.ts`, which imports `server-only`; ESLint also bans importing it from `.tsx` |
| AC-12 | No colour hex outside the theme | ✅ | Two browser-chrome literals moved to `lib/theme.ts` during verify |
| AC-13 | No `: any`, `as any` or `@ts-ignore` | ✅ | Grep clean across `app/`, `components/`, `lib/`, `features/` |
| AC-14 | service-due covers 6 named cases | ✅ | All 6 present, plus boundary cases |
| AC-15 | fuel covers 5 named cases | ✅ | All 5 present |
| AC-16 | document-expiry covers 5 named cases | ✅ | All 5 present |
| AC-17 | Console renders at 1280/768/375 in both themes | ⚠️ **Partial** | See "Honest gaps" |
| AC-18 | `.env.example` exists, `.env.local` ignored | ✅ | `git check-ignore .env.local` succeeds |

### Counts behind AC-7 and AC-8

- Tables created: **16** — profiles, vehicles, vehicle_documents, parts, trips,
  trip_checks, refuels, issues, maintenance_records, maintenance_parts,
  stock_movements, service_rules, service_status, alerts, settings, audit_log.
- `enable row level security` statements: **16** — one per table, no exceptions.
- Enums created: **14**.
- Policies created: **97**.
- Triggers created: **13** (plus 16 audit-field and 6 audit-log triggers in `0003_audit.sql`).
- Reporting views: **4**.
- Partial unique indexes enforcing invariants: **3** — one open alert per
  source, one open trip per driver, one open trip per vehicle.

### Unit test coverage by module

| Module | Tests | Covers |
|---|---|---|
| `thresholds` | 25 | Settings parsing, 14 malformed-input cases, level ranking |
| `service-due` | 25 | AC-14's 6 cases, month-clamping, leap years, EC-06 rule resolution |
| `fuel` | 22 | AC-15's 5 cases, distance-weighted averaging, anomaly thresholds |
| `document-expiry` | 8 | AC-16's 5 cases, worst-first ordering, EC-05 |

---

## Acceptance criteria — deferred, NOT verified

These were deferred by developer decision on 2026-12-04 (no Docker, no Supabase
CLI on the build machine). **None of them has been run even once.**

| # | Criterion | State |
|---|---|---|
| AC-D1 | `supabase db reset` applies all migrations and the seed | ⛔ Never executed |
| AC-D2 | `supabase test db` passes the RLS suite | ⛔ Never executed |
| AC-D3 | Each of the four roles lands on the correct shell | ⛔ Never executed |
| AC-D4 | A driver cannot read another driver's trip | ⛔ Never executed |
| AC-D5 | A deactivated profile is denied every operation | ⛔ Never executed |
| AC-D6 | Trip close raises the odometer; a lower reading does not | ⛔ Never executed |

**These gate the start of change 002.** The RLS policies, the triggers, the
functions and the views have been written carefully and reviewed against the
architecture document, but *written carefully* is not *verified*. The 97
policies in `0007_rls.sql` have never been evaluated by Postgres.

---

## Honest gaps

Three things fall short of the letter of the spec. None is hidden:

1. **AC-6 — migrations "parse as valid PostgreSQL" is partially met.** There is
   no Postgres and no `pg_query` binding on this machine, so the migrations were
   reviewed by eye, not parsed. Syntax errors, a mistyped column reference, or a
   function body that fails to compile would not have been caught. `supabase db
   reset` (AC-D1) is the real check.

2. **AC-17 — responsive rendering is unverified.** The layouts use Tailwind
   breakpoints that correspond to 1280/768/375, and both themes have distinct
   token sets, but no browser has rendered them: the dev server needs Supabase
   credentials to get past the proxy, and Playwright has no specs. This is a
   visual check for the first demo.

3. **WCAG AA contrast (NFR-07) is designed for, not measured.** The status
   tokens use separate foreground and surface values per theme specifically to
   pass AA as text, but no contrast checker has been run against them.

---

## Fixed during verification

Four issues were found and fixed while running the gates, rather than reported
as passing:

1. **Rows typed as `never` at every Supabase call site.** `ProfileRow` and
   `SettingRow` were `interface` declarations; postgrest-js constrains a table's
   Row against `Record<string, unknown>`, which a type alias satisfies through
   its implicit index signature and an interface does not. Converted to type
   aliases, with a comment in `lib/database.types.ts` so it is not reintroduced.

2. **ESLint crashed with "Converting circular structure to JSON."**
   `eslint-config-next` 16 exports a flat-config array; bridging it through
   `FlatCompat` is both unnecessary and fatal. Spread directly instead.

3. **`setState` inside an effect** in the theme toggle — the standard
   next-themes `mounted` workaround, which React 19's lint rules reject as a
   cascading render. Replaced with both icons rendered and the `dark` class
   choosing between them in CSS. No effect, no hydration mismatch, and it is
   correct before hydration rather than after.

4. **Two colour hex literals** in `app/layout.tsx` (`themeColor` metadata),
   breaking AC-12. Moved to `lib/theme.ts`; browser-chrome metadata cannot take
   a CSS variable, so the literal is unavoidable — but it now lives in one
   named place with the reason written down.

`typedRoutes` also rejected five untyped route strings. Rather than disabling
the check, routes are now typed: `NavItem` became a discriminated union where a
built item's `href` is a `Route` and an unbuilt one is a plain string, so the
compiler guarantees only built routes reach `<Link>`.

---

## Deviations from the plan

| Deviation | Reason |
|---|---|
| npm instead of pnpm | Proposal open question 2, approved as written. `CLAUDE.md` and `README.md` updated so the documents and the repository agree. |
| `middleware.ts` → `proxy.ts` | Next 16 renamed the convention; keeping the old name produced a build warning, and AC-1 requires none. |
| `vite-tsconfig-paths` removed | Vite now resolves tsconfig paths natively. One fewer dependency. |
| `vitest.config.ts` → `.mts` | Silences a Vite CJS/ESM warning. |
| `lib/theme.ts` added | Not in the file-changes map; added to satisfy AC-12 (see above). |

---

## Recommendation

Change 001 is complete as far as this machine allows, and the work that can be
proven is proven: 80 unit tests, a clean build, and a navigable shell.

**Before change 002 begins**, provision a Supabase project in an EU region and
run AC-D1 … AC-D6. The RLS suite in `supabase/tests/` was written for exactly
this and is the single highest-value thing to run next. Expect it to find
something — 97 policies written without execution would be unusual to get
perfect, and the suite exists to say so rather than to pass.
