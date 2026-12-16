---

# Verification Report: 009-list-reports-export

**Verified:** 2026-12-16
**Model:** Claude Opus 5.5 (claude-opus-5-5)
**Verdict:** PASS
**Re-verified:** 2026-12-16 at commit 3ba0175 (fix for Issues 1–3). The first pass, at 1dd0225, was PARTIAL.

## Quotes

- FR-9: "the same function, **unpaged**, through the caller's session" and "Above **10,000 rows** it returns 413".
- `features/reports/list-queries.ts:44` — `const { rows, total } = await def.run(client, params, 0, EXPORT_CAP);` then `:45` `if (total > EXPORT_CAP || rows.length > EXPORT_CAP) return { status: 'too_many', total };`
- `supabase/config.jsonc:19` — `"max_rows": 1000,`
- Live project, read-only Management API `GET /v1/projects/<ref>/postgrest` → `"max_rows":1000`
- Live project, read-only `select count(*)` over the last 12 months → `{"fuel_12m":2930,"trips_12m":1512,"maint_12m":222}`
- `app/app/reports/[slug]/export/route.ts:34` — `await requireRole(CONSOLE_ROLES);` (before any query)
- `app/app/reports/[slug]/export/route.ts:41` — `return plain(400, 'format must be xlsx or csv');` (literal, not in `lib/strings.ts`)
- `features/reports/export/cells.ts:396` — `const FORMULA_START = /^[=+\-@\t\r]/;`
- `supabase/migrations/0021_list_report_functions.sql:45-48` (and equivalent for every function) — `stable` / `security invoker` / `set search_path = public, pg_catalog`; `:301-313` revoke from public, anon; grant to authenticated.
- Gate evidence: lint clean; `tsc --noEmit` clean; build "✓ Compiled successfully"; Vitest "Tests 414 passed (414)"; db:test "passed 361, failed 0" (suite 150: 51 assertions); Playwright 66 passed, 0 failed, 28 skipped (mobile project, by design), `reports.spec.ts` 5/5.

## Acceptance Criteria

- ✅ **AC-1:** Each function returns exactly the in-range fixture rows: both ends inclusive, Rome boundaries for timestamps, the vehicle filter honoured. — `supabase/tests/150_list_reports.sql` fixtures include end-boundary rows (2000-03-31 in, 2000-04-01 out) and UTC/Rome crossings (breakdown 1999-12-31 23:30 UTC in, 2000-03-31 23:30 UTC out; trip t4 out; refuel r4 23:00 Rome in); assertions at lines 124, 140, 148, 160, 180, 186, 194. Suite passed live.
- ✅ **AC-2:** Each function's own filters narrow the rows; minor issue never a breakdown; open trip never in trips. — lines 134, 138 (maintenance type/performed_by), 152, 154 (severity/status), 170 (driver), 198, 200 (part/category); minor issue excluded by count 3 at 148 and SQL `x.severity in ('major','vehicle_stopped')` (0021:109); open trip t6 asserted absent at 172.
- ✅ **AC-3:** Totals match hand-computed figures and are identical on every row; trip distance excludes non-positive; l/100 km per definition. — line 126 `array_agg(distinct total_total_cost)` (one value on every row); 162 distance 1500 (0 km trip excluded, 0021:146 `filter (where t.distance_km > 0)`); 168 l/100 km 32.73 = 360×100/1100 (0021:149-152).
  - ⚠️ Edge case: only maintenance asserts "identical on every row" via `distinct`; other reports use `max(...)`. Window `over ()` makes them identical by construction, so this is a test-strength note only.
- ✅ **AC-4:** Expiry: current document and dated service appear with correct level and days left; superseded, km-only and after-`p_to` items do not; overdue before `p_from` appears first. — lines 206-219 (count 3; road_tax first with days_left −3; current insurance +10 not superseded +5; service level `upcoming`; kind filter; later start keeps overdue road tax). SQL 0021:289-290 `e.due <= p_to and (e.due >= p_from or e.due < v_today)`.
- ✅ **AC-5:** A driver and anon get 42501 from every function, and a reversed range gets 22023. — lines 224 (22023), 230-235 (driver, all six), 238 (anon).
  - ⚠️ Edge case: anon is asserted for `fn_report_maintenance` only, not all six. The revoke at 0021:301-306 covers all six, so this is a test-coverage gap, not a behaviour gap.
- ✅ **AC-6:** Filter parsing: defaults, future presets, invalid own filters dropped, `page` clamped. — `params.test.ts:14` (12 months / next 90 days), `:27`, `:36` (dropping), `:55` (`clamps page %j to %d`); `schema.test.ts:86`, `:92` (next 30/90/180).
- ✅ **AC-7:** CSV writer: BOM, CRLF, quoting, null, numbers, dates; every injection trigger prefixed, numbers not. — `csv.test.ts:12, 18, 23`, `it.each(['=SUM(A1)', '+1', '-1+1', '@cmd', '\tx', '\rx'])`, `:36` (`-5` unprefixed).
- ✅ **AC-8:** XLSX writer read back: header, numeric cells, date cells, totals row, injection prefix. — `xlsx.test.ts:29, 38, 49`. Dates are numeric serials with a `yyyy-mm-dd` / `yyyy-mm-dd hh:mm` format (`xlsx.ts:464, 469`), which is how Excel stores date cells.
- ✅ **AC-9:** Fleet Manager opens each of the six reports from `/app/reports`; table or empty state; no error card. — `reports.spec.ts` AC-9 passed. Since 3ba0175 it signs in as `MANAGER`, as the AC states.
- ✅ **AC-10:** On maintenance history a type filter rewrites the URL and narrows rows; CSV header = page headers and data rows = page total; XLSX parses with the same header. — `reports.spec.ts:87` and `:105` passed (`lines.length` = `total + 2`, XLSX `rows[0]` = page headers).
  - Resolved in 3ba0175. AC-10 now downloads the CSV after the type filter and asserts `after + 2` lines. The new AC-11b exports the fuel log, asserts `total > 1000` and checks `total + 2` lines, so it covers the export above 1,000 rows that Issue 1 broke.
- ✅ **AC-11:** Expiry calendar defaults to the next 90 days; overdue first. — `reports.spec.ts:130` passed (label "Next 90 days", preset pressed, days-left ascending).
- ✅ **AC-12:** Editor can download an export; driver opening a page or export URL is sent to `/driver`. — `reports.spec.ts:105` runs as `EDITOR` and downloads both files; `:145` driver redirected to `/driver`, export not 200 and no attachment. Route also checks `requireRole(CONSOLE_ROLES)` first (`route.ts:34`).
- ✅ **AC-13:** All earlier suites pass with 0021. — db:test "passed 361, failed 0".

## Test Results

- Lint: clean. Typecheck: clean. Build: succeeded (`/app/reports/[slug]` and `/app/reports/[slug]/export` present).
- Vitest: 31 files, 414/414 passed.
- db:test (live, Management API): 361 passed, 0 failed; suite 150 has 51 assertions.
- Playwright (serial, production build): 66 passed, 0 failed, 28 skipped (console-only journeys on the mobile `driver` project, by design). `tests/e2e/reports.spec.ts` 5/5 on the console project.

No test failures.

After fix 3ba0175, per the coordinator: lint clean, tsc clean, Vitest 414/414, `npm run build` OK, and `reports.spec.ts` **6/6** on the rebuilt production server, including AC-11b. The verifier re-ran `npm run typecheck` and `npm run lint` on 3ba0175; both are clean. The fix touches only TypeScript and e2e, not SQL, so the db:test result (361/0) still stands.

## Issues Found

1. **RESOLVED in 3ba0175. Exports above 1,000 rows were silently cut to 1,000 (blocking, FR-9 / NFR-2 / EC-1).** `reportAll` (`features/reports/list-queries.ts:44`) asks PostgREST for rows 0…10,000 in one request. PostgREST caps every response at `max_rows`, which is 1000 locally (`supabase/config.jsonc:19`) and on the live project (read-only `GET /v1/projects/<ref>/postgrest` → `"max_rows":1000`). `count: 'exact'` still reports the real total, so `total ≤ 10,000` passes the cap check at `:45`. The route then writes a file with only 1,000 data rows, and its "Total" row still shows the full-set window totals. Live data in the default 12-month range: fuel log 2,930 rows, trip log 1,512 rows. The default Fuel and Trips exports are therefore wrong today: they hold 1,000 rows while the totals line covers all of them. The spec requires the function "unpaged", with the 10,000-row cap as the only limit. **Fix:** in `reportAll`, fetch in pages of ≤ 1,000 (`range(i, i+999)` until `rows.length === total`), or until more than `EXPORT_CAP` rows have been seen. Then assert `rows.length === total` before writing, and fail with 500 if it does not hold, so the file can never be cut short again. Add a Playwright or integration assertion that the fuel-log CSV has `total + 2` lines.
   **Resolution (re-checked):** `reportAll` (`features/reports/list-queries.ts`) now reads the first chunk with `def.run(client, params, 0, EXPORT_CHUNK - 1)`, where `EXPORT_CHUNK = 1000`. It returns `too_many` when `first.total > EXPORT_CAP`, so exactly 10,000 is still allowed, matching "above 10,000". It then loops `def.run(..., rows.length, rows.length + EXPORT_CHUNK - 1)` until it has the total or gets an empty chunk, and `throw`s if `rows.length !== first.total`. The route turns that into a 500, so a short file can no longer ship. Because the offset is `rows.length`, the loop also stays correct if the server cap is ever below 1,000. Chunk order is stable: every 0021 function ends its `order by` with a unique key (`id`, `trip_id`, `mp.id`, `ref_id`). AC-11b proves it against live data (fuel log above 1,000 rows, `total + 2` lines). Remaining caveat (not blocking): a large export now makes up to 10 sequential RPCs, each recomputing the window totals. That is acceptable at POC scale.
2. **RESOLVED in 3ba0175 (`strings.reports.list.badFormat`). A hard-coded user-facing message (FR-14).** `app/app/reports/[slug]/export/route.ts:41` returns the literal `'format must be xlsx or csv'`. **Fix:** move it to `strings.reports.list` in `lib/strings.ts`.
3. **Mostly resolved in 3ba0175. Test coverage gaps (non-blocking).** AC-9 now runs as the Manager, and AC-10 now exports the filtered page. Still open: anon is asserted against one function only. The revoke in 0021:301-306 covers all six, so this is accepted as a note. AC-5 tests anon against one function only (`150_list_reports.sql:238`). AC-9 runs as the Owner, not the Fleet Manager the AC names (`reports.spec.ts:76`). AC-10's CSV/XLSX check exports the unfiltered page, not the filtered one. **Fix:** loop anon over all six functions, sign in as `MANAGER` in AC-9, and optionally export after applying the filter.

Checked with no problem found: all six functions are `stable security invoker` with a pinned `search_path` and use `fn_report_guard`. Execute is revoked from public and anon and granted to authenticated. Reads go through `createClient()` from `@/lib/supabase/server` (the user's session); there is no service-role import in `features/reports` or `app/app/reports`. URL params are validated with Zod (`z.guid()`) or against option lists. Neither directory contains `any` or hex colours. Formula-injection escaping is applied to every text cell in both writers. The route enforces the role before it parses or queries anything. The file name, content type and attachment header match FR-13. Null cells render "—". Export buttons are disabled at 0 rows or above the cap.

## Summary

**Passed:** 13/13 criteria
**Failed:** 0/13 criteria
**Verdict:** PASS

The 13 acceptance criteria pass on the evidence. The blocking FR-9 defect from the first pass (exports cut to PostgREST's 1,000 rows) is fixed in 3ba0175. The fix is a chunked read that fails if its row count disagrees with the total, and a new e2e (AC-11b) exports the 2,930-row fuel log in full. The FR-14 string issue is fixed too. The one item left open is a non-blocking test-coverage note: the anon check covers one of the six functions.

---
