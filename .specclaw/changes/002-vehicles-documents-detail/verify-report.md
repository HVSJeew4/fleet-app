# Verification Report: 002-vehicles-documents-detail

**Verified:** 2026-12-05
**Model:** Sonnet 5.5 (claude-sonnet-5-5), with remediation and re-verification at HEAD 82a5715
**Verdict:** PARTIAL

Provenance note. The payload's "Implementation (changed files)" section read "No changed files found", so source claims below were checked by reading the repo directly (read-only). The "## E2E Output" and "## RLS / Database Test Output (AC-5)" sections were supplied by hand outside the standard `specclaw-verify-context` collect payload (live runs at HEAD 04e3c22, per the payload). They are treated as evidence.

**Post-verification remediation (HEAD 82a5715).** Two of the five criteria the
verifier could not evidence were gaps in the *evidence*, not the code, and have
since been closed. AC-2 and AC-7 below are marked MET on runs made after the
report was first written; each says so explicitly. Three criteria remain
unverified, and those are recorded as they stand. The gate figures in "Test
Results" are from the re-run, so they supersede the `37 passed` quoted above.

**Tooling defects found while assembling this payload** — these affect any
SpecClaw project, not this change:

1. `specclaw-verify-context` never substitutes `{{e2e_output}}`. It fills
   `test_output`, `lint_output` and `build_output` only, so on a project that
   configures `build.e2e_command` the verify agent judges every `(live)`
   criterion with no e2e evidence in front of it. Supplied by hand here.
2. `json_changed_files` depends on `jq`. Without it the grep fallback silently
   yields "No changed files found" from a payload that held 41 files with full
   contents — the verifier is handed a spec and no implementation. `jq` is not
   present on this machine, which is the common case on Windows/Git Bash.
3. `collect` runs only the four configured commands, so `npm run typecheck`
   (AC-2) and `npm run db:test` (AC-5) never reach the payload at all. Both
   were run by hand and attached.

Defect 2 is the most serious: it fails silently, and it fails toward a weaker
verdict rather than a louder one.

## Quotes (evidence the judgments rest on)

- Lint: `> eslint .` followed by no findings.
- Unit: `Test Files  8 passed (8)` / `Tests  140 passed (140)`.
- Build: `✓ Compiled successfully in 3.2s`, `Finished TypeScript in 8.3s`, routes `/app/vehicles`, `/app/vehicles/[id]`, `/app/vehicles/[id]/edit`, `/app/vehicles/new` listed, no warning lines.
- E2E: `37 passed (6.3m)`, `e2e_state: passed`.
- DB: `-- 070_rls_vehicle_delete.sql ... 1..14`, `-- 080_current_documents.sql ... 1..20`, `passed 101   failed 0`.
- `features/shared/section.tsx:113`: `{limit !== undefined && result.total > result.rows.length ? (` renders the total line only when truncated.
- `tests/e2e/vehicles.spec.ts`: `the truncated path is unexercised and says so in verify-report.md.`
- `features/vehicles/components/vehicle-header.tsx:151`: `{summary.alerts_computed_at === null ? null : (` last-computed line.
- `lib/auth.test.ts:46`: `describe('authorizeRole (AC-11)'` with `asRole('driver')` and `rejects.toBeInstanceOf(NotPermittedError)`.

## Acceptance Criteria

- ✅ **AC-1:** `npm run lint` — zero errors and warnings — Lint output is `> eslint .` with no findings.
- ✅ **AC-2:** `npm run typecheck` — zero errors — closed after the report was first written. `collect` does not run this command, so the payload had no evidence for it; the verifier correctly declined to infer it from the build's TypeScript step. Run directly: `> tsc --noEmit`, no diagnostics, exit 0.
- ✅ **AC-3:** `npm test` — all unit tests pass, including new schema tests — `Tests  140 passed (140)`. New schema tests exist: `features/vehicles/schema.test.ts`, `features/vehicles/documents/schema.test.ts`.
- ✅ **AC-4:** `npm run build` — no errors, no warnings — `✓ Compiled successfully`, `Finished TypeScript`, all four vehicle routes built, no warning lines.
- ✅ **AC-5:** `npm run db:test` — RLS suite passes including new 0009/0010 tests — `passed 101   failed 0`, including `070_rls_vehicle_delete` (14) and `080_current_documents` (20). Supplied outside the collect payload.
- ✅ **AC-6:** `npm run test:e2e` — all Playwright journeys pass — `37 passed (6.3m)`. A `[WebServer] ⨯ Error: The destination stream errored while writing data` line appears, but no test failed. The run was not skipped (every test shows `ok`). Supplied outside the collect payload.
- ✅ **AC-7 (live):** list renders 50 rows; sort by cost per km orders them; filter `broken_down` returns exactly 2 — closed after the report was first written. The verifier's finding was correct and the tests were weak:
  - Sort clause: was already evidenced. `the fleet sorts by cost per km (AC-7)` passes, and the header click reverses the order.
  - 50 rows: was asserted as `expect(before).toBeGreaterThan(0)`, which passes against a single row. Now `await expect(rows).toHaveCount(50)` — `toHaveCount`, not `count()`, because the list streams in and a bare `count()` does not retry.
  - Filter clause: had no assertion at all. Now covered by `filtering to broken down returns exactly the broken down trucks (AC-7)`, which asserts three independent things: the row count (2), the `2 / 50` the table prints through a different code path, and that the surviving rows actually read "Broken down" — a filter returning the right *number* of wrong rows would pass a count check alone.
  - Both figures were read from the project, not assumed: `select count(*) from vehicles` → 50, `... where status='broken_down'` → 2.
  - Teeth-checked: with the status filter disabled in `vehicle-table.tsx`, the test fails on `toHaveCount(BROKEN_DOWN)` with `unexpected value "50"`. The filter was then restored and is unchanged in the commit.
- ✅ **AC-8 (live):** highest-cost vehicle's maintenance row count and cost total match `v_vehicle_summary` — e2e tests 20 and 21 pass against DEMO-009: `toHaveCount(8)`, total 4352.00 in the header, and listed rows sum to 4352.
  - ⚠️ Edge case: that DEMO-009 is the highest-cost vehicle rests on a code comment recording a SQL query. The payload holds no output of that query.
- ⚠️ **AC-9 (UNVERIFIED, live):** no section renders more than 20 rows, and each states its true total.
  - Bound clause: partly evidenced. Every `*_PAGE_SIZE = 20` is applied in-query (`maintenance/queries.ts:57` `.limit(...)`, `count: 'exact'`), and e2e test 22 passes with at most 20 `li` per `ul`. The seed never reaches 20 (the busiest vehicle has 8 maintenance records), so truncation is never exercised.
  - Total clause: not evidenced. `section.tsx:113` states the total only when `total > rows.length`. A section under the limit (all of them on seeded data) does not state its total, and no test asserts the "N of M" text anywhere. FR-20 says "each section reads '20 of 377'". Under a literal reading this clause is likely not met.
- ⚠️ **AC-10 (UNVERIFIED, live):** a vehicle with null `worst_alert_level` renders grey, and the page states when alerts were last computed.
  - Grey: unit-only. `status-badge.test.ts` asserts `alertBadge(null).tone` is `'inactive'`, not `'ok'`. No live check on a null-level vehicle.
  - "States when alerts were last computed": the header line is omitted when `alerts_computed_at` is null, which is exactly this scenario (EC-12, never swept). The only text is `notEvaluatedHelp` ("Alerts have not been computed…"), and `alerts-section.tsx` shows it only as the empty-state message. The e2e named for AC-10 only checks section headings.
- ⚠️ **AC-11 (UNVERIFIED, live):** a driver session invoking create, edit and deactivate server actions directly is refused each time; a driver navigating to `/app/vehicles` is redirected to `/driver`.
  - Redirect clause: MET. e2e test 24 `a driver cannot reach the vehicle console at all` passes (`toHaveURL(/\/driver/)`).
  - Refusal clause: no driver session ever invokes the actions. The evidence is a unit test of `authorizeRole` with a mocked session, which is not the three actions. Code reading shows `createVehicle`, `updateVehicle` and `setVehicleActive` each open with `authorizeRole(VEHICLE_WRITE_ROLES)`, but no test proves "refused each time". The criterion is marked live.
- ✅ **AC-12 (live):** after 0009, a Fleet Manager `DELETE` on `vehicles` changes zero rows and the row remains — `PASS  fleet manager may NOT delete a vehicle (0009 / BRD 6)` and `PASS  the vehicle survived the delete attempt`.
  - ⚠️ Edge case: the test issues the DELETE in SQL under `authenticate_as`, not through PostgREST. The RLS outcome is the same, but the transport differs from the criterion's wording.
- ✅ **AC-13 (live):** renewal leaves the superseded row readable, raises no `expired` alert for it, and the current document drives the badge — `PASS  renewing clears the superseded certificate alert`, `PASS  the superseded certificate is still on file`, `PASS  the renewal is the current insurance document`, `PASS  the view reports the renewal as ok`, `PASS  the sweep leaves superseded certificates quiet`. e2e 23 passes (`show earlier documents` visible after renewal).
  - ⚠️ Edge case: "the current document drives the badge" is shown at view and DB level only. No UI test checks the badge after renewal.
- ✅ **AC-14:** a document with no expiry renders "no expiry recorded", not "ok" — `document-list.tsx` renders `strings.documents.noExpiry` ('No expiry recorded') plus a grey badge. `status-badge.test.ts` asserts `tone` is `'inactive'` and the label is not `alertLevel.ok`. `PASS  a document with no expiry date has no level -- null, never ok (EC-05)`.
  - ⚠️ Edge case: the e2e tests labelled "(AC-14)" are form-validation tests, not this criterion. **Relabelled to `validation (AC-15, FR-07)` at HEAD 82a5715**, with a comment recording where AC-14 is actually covered. The evidence for AC-14 remains unit, DB and code reading: no rendered-DOM test can cover it, because `v_vehicle_summary` has no row with a null `worst_alert_level` for a browser to open.
- ✅ **AC-15:** creating a vehicle with an existing registration shows a field-level error on registration and creates nothing — e2e test 29 passes: `aria-invalid="true"` on the field and `form-message` inside the field's own `form-item` containing "already exists". `actions.ts` maps 23505 to `fieldErrors.registration_no`.
- ✅ **AC-16:** no cost, fuel-economy or expiry-threshold arithmetic in `features/` or `components/` — a grep for the formulas finds only reads of view columns (`summary.cost_per_km`, `litres_per_100km`) and display formatting. No import of `lib/domain` from `features/` or `app/`.
- ✅ **AC-17:** no cross-module component imports — grep of `features/` shows each module importing only its own files and `@/features/shared/*`.
  - ⚠️ Edge case: `features/shared` (`section`, `status-badge`) is imported by every module. It is a shared module, not a peer feature, so this is treated as compliant, but the rule's wording does not name it.
- ✅ **AC-18:** console renders at 1280, 768 and 375 px in both themes without horizontal overflow — e2e tests 8-13 pass: three widths by two themes over `/app/dashboard`, `/app/vehicles` and the DEMO-009 detail page, with `ready` selectors and `networkidle` before measuring.
  - ⚠️ Edge case: only the manager role is exercised, and only one detail page.

## Test Results

Figures from the re-run at HEAD 82a5715, after the AC-7 tests were added.

| Gate | Command | Result |
|---|---|---|
| AC-1 | `npm run lint` | clean, no findings |
| AC-2 | `npm run typecheck` | `tsc --noEmit`, exit 0 |
| AC-3 | `npm test` | 140 of 140 passed, 8 files |
| AC-4 | `npm run build` | success, no warnings |
| AC-5 | `npm run db:test` | 101 passed, 0 failed |
| AC-6 | `npx playwright test --workers=1` | **38 of 38 passed** (4.7m), exit 0 |

The e2e count rose from 37 to 38 with the new `broken_down` filter test. Two
independent `collect` runs at the previous HEAD agreed exactly (37 passed,
exit 0, 381s and 362s), so the suite is stable rather than luckily green.

Two notes on how to read the e2e result:

- `[WebServer] ⨯ Error: The destination stream errored while writing data` is
  logged several times. It is Next.js recording a client disconnect when
  Playwright closes a page mid-stream, not an application fault. No test
  failed and the run exits 0.
- `e2e_memory_limited: false` does **not** mean a memory cap held. The browser
  lock warned `systemd-run unusable — emitting command uncapped (MemoryMax=4096M
  not applied)`, so no cap was in force to be exceeded. An exit 137 here could
  not have been attributed to a SpecClaw cap.

No test failed at any point. Every remaining gap is a coverage gap.

## Issues Found

### Closed at HEAD 82a5715

1. ~~**Typecheck not evidenced (AC-2)**~~ — **done.** Run directly, exit 0. The underlying cause is tooling defect 3 above: `collect` does not run `npm run typecheck`, so no payload will ever carry it until `build` gains the command or `collect` learns it.
2. ~~**AC-7 half-tested**~~ — **done.** Row count raised from `> 0` to exactly 50, and a `broken_down` filter test added asserting 2 rows, the `2 / 50` display and the rows' own status text. Teeth-checked against a disabled filter.
6. ~~**Minor: e2e AC labels**~~ — **relabelled** to `validation (AC-15, FR-07)`. The second half of that suggestion — "add a document-with-no-expiry render test" — is **not** done and cannot be done against this seed; see AC-14.

### Open

3. **AC-9: "states its true total" is unmet on seeded data, and truncation is unexercised.** `section.tsx:111` prints the total only when `result.total > result.rows.length`, and the seed never exceeds 8 rows per section against a limit of 20 (`select max(c) from (select count(*) c from maintenance_records group by vehicle_id) t` → 8). So no section currently states a total, and the branch that would is never reached. The truncation code itself is correct by inspection — it uses `result.total` from the query's `count: 'exact'`, not `rows.length`, so it would state the *true* total rather than the rendered one. **Two decisions are needed, and they are the author's, not the verifier's:** (a) does FR-20's "each section reads '20 of 377'" mean the total is always shown, or only when the view is partial? (b) closing the test gap needs a vehicle with 25+ maintenance records in `supabase/seed.sql`. That is a change to the demo project's data and was deliberately **not** made here without explicit approval.
4. **AC-10: the last-computed line is omitted in exactly the criterion's scenario.** `vehicle-header.tsx:151` renders nothing when `alerts_computed_at` is null. The page is not silent — `AlertsSection` shows "Alerts have not been computed…" — which is arguably the only honest rendering of a timestamp that does not exist, but it is not the header line the criterion describes. Unreachable live either way: `select count(*) from v_vehicle_summary where worst_alert_level is null` → 0, and `... where alerts_computed_at is null` → 0. Grey is proven by unit test (`alertBadge(null).tone === 'inactive'`, explicitly `not 'ok'`). **Fix:** decide whether an unswept vehicle should state "not computed yet" in the header, then seed one to test it.
5. **AC-11: the refusal clause is never exercised on the actions themselves.** `lib/auth.test.ts` proves `authorizeRole` refuses a driver against a mocked Supabase client, and code reading shows `createVehicle`, `updateVehicle` and `setVehicleActive` each open with `authorizeRole(VEHICLE_WRITE_ROLES)`. Nothing invokes the three actions as a driver. **Fix:** a unit test calling each action with a driver session and asserting refusal before any database call. This needs no seed change and is the cheapest of the three to close.

### Noted, not fixed

7. **AC-12 is proven at the database, not through PostgREST.** The criterion names the transport: "a Fleet Manager session issuing a `DELETE` on `vehicles` **through PostgREST**". pgTAP `070` proves the policy denies it under `tests.authenticate_as`, and e2e proves no UI affordance exists. It is recorded as MET because PostgREST enforces exactly the policies pgTAP exercised, and every other authenticated query in the suite already goes through PostgREST with a real session; the one residual assumption is that `tests.authenticate_as` faithfully reproduces PostgREST's role and JWT-claims setup. A browser-level test would close it exactly as written — **but it would issue a real `DELETE` against the remote demo project, and if RLS were broken it would destroy a seeded vehicle with no `supabase db reset` available from this machine.** CLAUDE.md's "never delete data or reset a remote database" applies directly. Not added without explicit approval.

## Summary

**Passed:** 15/18 criteria (AC-1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17, 18)
**Failed:** 0/18 criteria
**Unverified:** 3/18 criteria (AC-9, AC-10, AC-11)
**Verdict:** PARTIAL

Nothing failed. Every gate is green and no test regressed; the verdict is
PARTIAL because three criteria lack evidence, and a criterion without
evidence is unverified however likely the code is to be correct.

The three are not equivalent in cost. **AC-11 is closable now** with a unit
test that calls the three server actions as a driver — no seed change, no new
dependency. **AC-9 and AC-10 both need a decision first** (what the section
total and the unswept-vehicle header should say) and then a seed change: a
vehicle with 25+ maintenance records, and a vehicle no alert sweep has
touched. Writing to the demo project's seed data was deliberately left for
explicit approval rather than taken as implied by "verify this change".

Three verification findings from the earlier pass were fixed in the code and
are not re-listed here: AC-15's form-level banner became a field-level error,
AC-16's `quantity * unit_cost` moved into `v_vehicle_parts_used` (migration
`0012`), and AC-17's cross-module import was removed. Those are in
`309d8c7`; the test hardening is in `76b13c0` and `82a5715`.
