# Verification Report: 002-vehicles-documents-detail

**Verified:** 2026-12-05
**Model:** Sonnet 5.5 (claude-sonnet-5-5)
**Verdict:** PARTIAL

Provenance note. The payload's "Implementation (changed files)" section read "No changed files found", so source claims below were checked by reading the repo directly (read-only). The "## E2E Output" and "## RLS / Database Test Output (AC-5)" sections were supplied by hand outside the standard `specclaw-verify-context` collect payload (live runs at HEAD 04e3c22, per the payload). They are treated as evidence. No command was re-run by this verifier. `npm run typecheck` output is absent from the payload.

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
- ⚠️ **AC-2 (UNVERIFIED):** `npm run typecheck` — zero errors — No typecheck output is in the payload. The build's `Finished TypeScript in 8.3s` with a successful build is strong indirect evidence, but it is not the criterion's command. Run `npm run typecheck` to close this.
- ✅ **AC-3:** `npm test` — all unit tests pass, including new schema tests — `Tests  140 passed (140)`. New schema tests exist: `features/vehicles/schema.test.ts`, `features/vehicles/documents/schema.test.ts`.
- ✅ **AC-4:** `npm run build` — no errors, no warnings — `✓ Compiled successfully`, `Finished TypeScript`, all four vehicle routes built, no warning lines.
- ✅ **AC-5:** `npm run db:test` — RLS suite passes including new 0009/0010 tests — `passed 101   failed 0`, including `070_rls_vehicle_delete` (14) and `080_current_documents` (20). Supplied outside the collect payload.
- ✅ **AC-6:** `npm run test:e2e` — all Playwright journeys pass — `37 passed (6.3m)`. A `[WebServer] ⨯ Error: The destination stream errored while writing data` line appears, but no test failed. The run was not skipped (every test shows `ok`). Supplied outside the collect payload.
- ⚠️ **AC-7 (UNVERIFIED, live):** list renders 50 rows; sort by cost per km orders them; filter `broken_down` returns exactly 2.
  - Sort clause: evidenced. `the fleet sorts by cost per km (AC-7)` passes, and the header click reverses the order.
  - 50 rows: no assertion. The e2e only asserts `before` greater than 0.
  - Filter clause: no assertion. The `broken_down` filter exists in code (`vehicle-table.tsx`, status options), but no test applies it or counts 2 rows.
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
  - ⚠️ Edge case: the e2e tests labelled "(AC-14)" are form-validation tests, not this criterion. No rendered-DOM test covers it, so the evidence is unit, DB and code reading.
- ✅ **AC-15:** creating a vehicle with an existing registration shows a field-level error on registration and creates nothing — e2e test 29 passes: `aria-invalid="true"` on the field and `form-message` inside the field's own `form-item` containing "already exists". `actions.ts` maps 23505 to `fieldErrors.registration_no`.
- ✅ **AC-16:** no cost, fuel-economy or expiry-threshold arithmetic in `features/` or `components/` — a grep for the formulas finds only reads of view columns (`summary.cost_per_km`, `litres_per_100km`) and display formatting. No import of `lib/domain` from `features/` or `app/`.
- ✅ **AC-17:** no cross-module component imports — grep of `features/` shows each module importing only its own files and `@/features/shared/*`.
  - ⚠️ Edge case: `features/shared` (`section`, `status-badge`) is imported by every module. It is a shared module, not a peer feature, so this is treated as compliant, but the rule's wording does not name it.
- ✅ **AC-18:** console renders at 1280, 768 and 375 px in both themes without horizontal overflow — e2e tests 8-13 pass: three widths by two themes over `/app/dashboard`, `/app/vehicles` and the DEMO-009 detail page, with `ready` selectors and `networkidle` before measuring.
  - ⚠️ Edge case: only the manager role is exercised, and only one detail page.

## Test Results

- Lint: clean.
- Vitest: 8 files, 140 of 140 passed.
- Build: success, no warnings.
- Playwright: 37 of 37 passed (console and driver projects), with one non-failing `[WebServer]` stream error logged during test 18-19.
- pgTAP: 101 passed, 0 failed.
- No test failed. The gaps are coverage gaps, not failures.

## Issues Found

1. **Typecheck not evidenced (AC-2)** — no `npm run typecheck` output is in the payload. **Fix:** include it in the collect step, or run it and attach the output.
2. **AC-7 half-tested** — nothing asserts 50 rows or that filtering `broken_down` yields exactly 2. **Fix:** add a live e2e that counts the unfiltered rows (50) and the `broken_down` rows (2).
3. **AC-9 "states its true total" not met on seeded data, and truncation unexercised** — `section.tsx:113` prints the total only when truncated, and the seed never exceeds 8 rows per section. **Fix:** decide whether FR-20 means always showing "N of M". If so, always render the total. Either way, add a test that seeds more than 20 rows (the EC-09 case) and asserts "20 of N".
4. **AC-10 last-computed statement absent in the null case** — the header omits the line when `alerts_computed_at` is null, and no live test checks the grey badge. **Fix:** render an explicit "Alerts not computed yet" line in the header for null, and add an e2e that opens an unswept vehicle and asserts the grey badge and the text.
5. **AC-11 never exercised on the actions** — only `authorizeRole` is unit-tested. **Fix:** a unit test that calls `createVehicle`, `updateVehicle` and `setVehicleActive` with a driver session and asserts refusal before any database call, or a live driver-session POST test.
6. **Minor: e2e AC labels** — the "validation (AC-14)" tests are not AC-14. **Fix:** relabel them, and add a document-with-no-expiry render test.

## Summary

**Passed:** 13/18 criteria (AC-1, 3, 4, 5, 6, 8, 12, 13, 14, 15, 16, 17, 18)
**Failed:** 0/18 criteria
**Unverified:** 5/18 criteria (AC-2, 7, 9, 10, 11)
**Verdict:** PARTIAL
