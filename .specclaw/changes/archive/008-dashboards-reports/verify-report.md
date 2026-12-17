**Verdict:** PASS

# Verify report: 008-dashboards-reports

## Summary

The implementation meets all 14 acceptance criteria. I re-ran lint, typecheck, Vitest, the live pgTAP suite and the dashboard Playwright spec myself, and all passed. The SQL does the computing. The TypeScript only formats, filters and sorts the top-15 ranking. Both functions are security invoker, check the role, and have execute revoked from public and anon. I found no BLOCK findings. The WARN findings are test gaps and leftover test data from an earlier change, not defects in 008.

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-1 | MET | `supabase/tests/140_dashboard.sql`, 8 AC-1 assertions on hand-computed totals (530 / 510 / 380 / 1500 / 32.73 / 0.3533 / 4 / 2). All PASS in my `db:test` run. |
| AC-2 | MET | 140: month count, month list, per-month figures with zeros filled in, and null l/100km for a month with no fuel. The totals-equal-month-sums check is implicit in the fixture values. |
| AC-3 | MET | 140: vehicle A figures, vehicle B l/100km, TEST-143 has null `cost_per_km` and `litres_per_100km`, TEST-144 is absent, and `by_category`, `by_type` and `by_performer` are asserted. |
| AC-4 | MET | 140: order 141, 142, 143 (breakdowns, then repair cost). The SQL excludes vehicles with `breakdowns = 0 and repair_cost = 0`. TEST-144 is absent from the vehicle list. |
| AC-5 | MET | 140: filtered total 450, one vehicle listed, and `fleet_litres_per_100km` stays 32.73 under the filter (`t_all`). |
| AC-6 | MET | 140 boundary fixtures cover 2000-01-01 and 2000-03-31 in, 1999-12-31 and 2000-04-01 out, and Rome-midnight trips, refuels and issues. |
| AC-7 | MET | 140: reversed range and range over 5 years raise 22023. Driver and anon raise 42501. |
| AC-8 | MET | 140: 8 events across 5 kinds, newest first, nothing from another vehicle, driver gets 42501. The `alert` kind has no fixture (WARN-1). |
| AC-9 | MET | `npm run db:test` run by me: 302 passed, 0 failed. |
| AC-10 | MET | `features/reports/schema.test.ts` and `format.test.ts`. Vitest 379/379 in my run. |
| AC-11 | MET | `tests/e2e/dashboard.spec.ts:41`, passed in my run. |
| AC-12 | MET | `dashboard.spec.ts:63`, passed in my run. |
| AC-13 | MET | `dashboard.spec.ts:85`, passed in my run. |
| AC-14 | MET | `dashboard.spec.ts:102`, passed in my run. The nav flags are in `components/nav/nav-config.ts` and the driver redirect is `requireRole(CONSOLE_ROLES)`. |

## Gate results

Run by me:
- `npm run lint`: 0 problems.
- `npm run typecheck`: clean.
- `npm test`: 28 files, 379/379 passed.
- `set -a && . ./.env.local && set +a && npm run db:test`: passed 302, failed 0.
- `npx playwright test dashboard --project=console --workers=1`: 4/4 passed.

Builder-reported, not re-run by me:
- The live apply of 0020 with its before/after snapshot.
- The full Playwright run (56 passed / 23 skipped / 3 timeouts in 007/004 specs / 2 did not run, then 7/7 on rerun).
- `npm run build`. A production server was already running, so I did not rebuild.

## Other checks

- **FR-6 (null and failure states):**
  - `format.ts` renders null and undefined as "—".
  - SQL returns null, not 0, for `litres_per_100km` and `cost_per_km`.
  - `fleetDashboard` wraps the RPC and the Zod parse. Any failure returns `failed`, and both pages show an error card with no figures.
  - A chart with no data shows "No data in this range".
  - Line charts use `connectNulls={false}`.
- **NFR-1:** The page code only picks fields. The only TS logic is these three things:
  - `ranked()` filters out null and non-positive values.
  - `RankedBars` sorts and slices the top 15.
  - KPI tiles add the service and document alert counts.

  This is presentation, not business logic.
- **NFR-2:** One RPC per page for the figures. The vehicle report adds one RPC for the timeline.
- **NFR-3:** No hex or `rgb`/`hsl` values in the new components. Charts use `var(--chart-1)` and `var(--muted-foreground)`, `--border`, `--popover` and so on. The KPI tiles use the `text-status-*` classes. This is a deviation from D7: the average line uses the muted ink, not `--status-upcoming`. It is declared in status.md and is a sound choice.
- **Security:** Both functions and the `fn_report_guard` helper are `security invoker` and `stable`. Each calls the guard, which checks `auth_is_active()` and the role and raises 42501. Each has `revoke ... from public, anon` and `grant ... to authenticated`. The reverse SQL is in the migration header. The migration only adds functions: no table changes and no new dependency (NFR-5).
- **CLAUDE.md:**
  - Strings come from `lib/strings.ts`.
  - No `any` in the new code.
  - Types are regenerated.
  - Tests are present.
  - The range schema is a single Zod schema in `features/reports/schema.ts`.
  - The sidebar change (scrolling phone nav) is out of the task list but declared and reasonable.

## Findings

- **WARN-1:** `140_dashboard.sql` has no fixture for the `alert` timeline kind, EC-3 (downtime without an end), or the `stock` and `alerts` blocks of the document. The code looks correct, but it is unasserted. Add assertions in a follow-up, or in 009.
- **WARN-2:** Test debris from the timed-out 004 maintenance e2e run is still in the live database. A repair record `8509a3cc-205a-4b17-9bab-3fade454b65c` and the part `E2E-1797415493008` remain, as status.md notes. It is not 008's doing, but NFR-5 says no data changes, so the developer should decide about cleanup before the PR.
- **NOTE-1:** The status.md Build and Verify rows and its task counter are stale (Pending, 0/0). `status.md` and `tasks.md` have uncommitted edits.
- **NOTE-2:** The range guard is `p_to - p_from > 1830` days, slightly more than 5 years (1826 days). This is harmless.
- **NOTE-3:** The timeline includes closed trips with a non-positive distance, while the dashboard excludes them. The spec only says "closed trips", so this is acceptable. The amount shown can be zero or negative on bad data.
- **NOTE-4:** The AC-11 e2e check on "figures" is loose (`€\d`, `\d km`). It is adequate, since pgTAP carries the actual values.

## Post-verify follow-up (builder, 2026-12-16)

- **WARN-1 resolved.** `140_dashboard.sql` now has 41 assertions (was 33). New fixtures: an alert on TEST-141 in range (timeline kind `alert`); a 2001 repair on TEST-144 with downtime start and no end (EC-3: cost counts, downtime 0); a part with stock -1 below minimum 5 (ranks first in `low_items`). The `stock` and `alerts` current-state blocks are checked against an independent read of the same rows, because live data is in them too. `npm run db:test`: **310 passed, 0 failed** live, all in rolled-back transactions. A post-check confirmed no fixture persisted: 0 T140 parts, 0 test alerts, 0 TEST-14x vehicles, 0 pre-2002 maintenance records.
- **WARN-2 open — developer decision.** E2E debris from the timed-out 004 maintenance run: repair record `8509a3cc-205a-4b17-9bab-3fade454b65c` using 2 of the throwaway part `E2E-1797415493008`. 008 does not delete data without the developer's go-ahead.
- **Notes accepted as-is.**
  - The 1830-day guard is "five years" with leap days rounded up, and it matches `MAX_RANGE_DAYS` in `features/reports/schema.ts`.
  - The timeline lists every closed trip because it is an event log. Only the dashboard's distance figures exclude non-positive trips (spec definitions).
