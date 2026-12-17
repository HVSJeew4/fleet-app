# Status: Excel import, demo data, polish and staging demo (step 7)

**Change:** 010-excel-import-demo-polish
**Started:** 2026-12-16
**Last Updated:** 2026-12-16

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Proposal | ✅ Approved |  |
| Spec | ✅ Done |  |
| Design | ✅ Done |  |
| Tasks | ✅ Done |  |
| Build | 🔨 In-progress |  |
| Verify | ⚠️ Partial | PARTIAL |
| Archived | ✅ Done |  |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0

## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|

## Issues

- **T1 (2026-12-16):** `xlsx` 0.18.5 (npm) replaced by `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (pinned exactly). 0.20.3 is the latest on the CDN (`xlsx-latest/package/package.json`).
  - SheetJS publishes no checksum file on the CDN, and no `.sha256`, `.sha512` or `.sha1` exists. So the tarball was fetched independently with curl, and its sha512 matches the lockfile integrity: `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`.
  - This is a consistency check between two downloads, not proof against a CDN-side compromise. Stated as such for the PR.
  - 009 report tests 53/53, typecheck and lint clean. `npm audit`: 0 vulnerabilities, though it no longer covers xlsx.
- **T2 (2026-12-16):** 0022 + pgTAP 160 (63 assertions). Dry run with 0022 inlined in every suite: 424 passed, 0 failed. Post-check live: no 0022 objects, 50 vehicles, 83 parts. Not applied live.
  - The dry run found and fixed 2 defects:
    - history for a vehicle that is both in the file and already stored got through;
    - the transaction-local `app.import_run_id` outlived `fn_import` within the caller's transaction, so a later direct insert could stamp a row. It is now cleared before returning.
- **T3 (2026-12-16):** 0022 applied live with the developer's go-ahead.
  - Snapshot before and after unchanged: vehicles 50, documents 151, maintenance 377, parts 83, movements 210, open alerts 250, service_status 350, profiles 7.
  - Grants: anon cannot execute `fn_import`, `fn_undo_import` or the helpers; authenticated can execute the two public functions.
  - `import_runs` has RLS on, with 3 policies. 4 guard triggers. 0 stamped rows.
  - Types regenerated; typecheck clean; `db:test` 424/424 live.

- **T4 (2026-12-16):** two deviations from design D2, both small.
  - The workbook is read with `cellDates: false`, not `true`. A date cell then arrives as its Excel serial, and `cellToDate` turns it into yyyy-mm-dd itself, honouring the 1904 date system. `cellDates: true` builds JS Dates in the server's local zone, which can shift a date by a day; SheetJS's own `SSF.parse_date_code` is typed `any`, which rule 9 forbids.
  - Columns are found by header, in any order and any case, rather than in template order. Missing and unknown headers are still refused and named.
  - The zip guard trusts the sizes the central directory declares. A hand-made zip can understate them; the 2 MB upload cap bounds that, and the import is Fleet Manager only. Noted in `zip-guard.ts`.
  - `writeWorkbook` (several sheets) was added to the 009 writer; `writeXlsx` now calls it, and the 009 tests pass unchanged.
- **T5 (2026-12-16):** page, actions, template route, nav, 2 MB body limit. Probed on a production build with the five `@dry` tests of `import.spec.ts` (template download, sample check, a database-side error, Editor kept out, Owner read-only): 5 of 5 pass. Live counts after: vehicles 50, documents 151, maintenance 377, parts 83, movements 210, import_runs 0 — unchanged. Check and Import are one action with an `intent`, so both take the same path. `limits.ts` keeps SheetJS out of the browser bundle.
- **T7 (2026-12-16):** run on the live project with the developer's go-ahead.
  - **First attempt, process slip:** the before-snapshot query had an error (`alerts.resolved_at` does not exist), and piping it through `tail` hid the failure from the `&&` chain, so the run started without a before-snapshot. That run's write step failed before writing anything: no `import_runs` row, no stamped rows, counts equal to the post-dry-run check taken minutes earlier. Snapshot runs now use `set -o pipefail`, write to a file, and the run proceeds only when that file holds the counts table.
  - **Bug found:** React 19 resets a form after its action, which emptied the file input behind an enabled Import button; the input is `required`, so the browser silently refused to submit. `import-panel.tsx` now submits by hand (`onSubmit` → `startTransition(formAction)`), so the checked file stays selected.
  - **Second run:** `import.spec.ts` 6 of 6 pass (5 `@dry`, plus the import → refused again → Owner undo → clean check journey). Before and after: vehicles 50, documents 151, maintenance 377, parts 83, movements 210, alerts 445, service_status 350, stamped vehicles 0. One `import_runs` row remains, status `undone` (`fleet-e2e-0e32b1.xlsx`), kept as the audit trail.
  - `reports.spec.ts`: new AC-11 label test (maintenance report, its CSV, expiry calendar); 7 of 7 pass.
- **T8 (2026-12-16):** 0023 written, not applied. Dry run with 0023 inlined into every suite: 451 of 451 (424 earlier + 27 in 170). Live after: profiles 7, active owners 1, no test logins, no new function or trigger.
  - The guard also runs on delete, so the last active Owner cannot be deleted either.
  - A null `auth.uid()` (SQL editor, migrations, service role) skips the caller rules but not the last-Owner rule.
  - "The last active Owner cannot be demoted by another Owner" (AC-8) cannot be reached literally: a second active Owner means the first is not the last, and an inactive Owner can do nothing. 170 tests the rule on the system path (deactivate, demote, delete), plus "an Owner may deactivate another Owner while one remains".
- **T9 (2026-12-16):** 0023 applied live with the developer's go-ahead.
  - Before: profiles 7 (owner, fleet_manager, editor, 4 drivers, all active), 1 active owner, vehicles 50, parts 83, no 0023 objects. Apply: ok. The first after-snapshot hit a Supabase Management API 502 (Cloudflare); retried once the API recovered: profiles and roles unchanged, both functions present, trigger enabled.
  - Grants: anon cannot execute `fn_add_profile`; authenticated can; authenticated cannot execute the trigger function; `fn_add_profile` is security definer.
  - Types regenerated; live `db:test` 451 of 451.
  - Users page, actions (11 Vitest), nav (no "soon" items; Trips and fuel → `/app/reports/trips`; `/app/trips` redirects).
  - `users.spec.ts` 5 of 5 and `dashboard.spec.ts` 4 of 4 (nav assertion extended for AC-12). FR-21's "dedicated fixture profile" needs a new login, which only the Supabase dashboard can create, so the spec uses Demo Driver C (driver3): Editor and back, with an `afterAll` restore. Profiles identical before and after.
- **T10 (2026-12-16):** state-based waits (design D11).
  - maintenance AC-15: counts rows only after the repair rows have left the table (the URL changes before the filtered list arrives).
  - maintenance AC-14+17: `expectStock` polls the part page until the figure lands (30 s); the describe block gets 180 s.
  - alerts AC-15: 30 s waits on the alert row and the acknowledged state, then a reload confirms it stuck.
  - NFR-1 guard is `lib/no-service-role.test.ts` (Vitest only includes `lib/`, `features/`, `offline/`, so not `tests/unit/` as the design said). Checked by planting a leak: it failed, naming the file.
  - alerts + maintenance specs 7 of 7. Live after vs before: parts +1 and movements +5 (the E2E part; parts cannot be deleted and the ledger is append-only, as on every earlier run), unacknowledged alerts −2 (AC-12, AC-15); vehicles, maintenance and rules unchanged.
- **T11 (2026-12-16):** README **Deploy (staging)** section (env vars with source, user and exposure; Vercel settings, `fra1`, Node 22; Supabase redirect URLs; migrations; the SheetJS CDN watch and upgrade steps). Also refreshed the README's stale status table (it listed 002–007 as not started), the database section (8 migrations / 67 assertions → 23 / 451) and the scripts table. `docs/DEMO.md`: the four BRD §13 journeys as steps, accounts by role, no passwords; labels checked against `lib/strings.ts` and the seed.
- **T12, the full gate (2026-12-16/17), on a clean tree at `73fa4fc`:**
  - lint clean; typecheck clean; Vitest 523 of 523 (42 files); live `db:test` 451 of 451; `npm run build` clean.
  - Full Playwright, serial, production build: **79 passed, 0 failed, 41 skipped** (22.0 min). Every skip is a project split: 7 phone-only journeys (driver, issues) on the console project, 34 desktop journeys on the phone project; each ran and passed in its own project. No retries.
  - Live before → after: vehicles 50 → 50, documents 151 → 151, maintenance 377 → 377, parts 84 → 88, movements 215 → 225, unacknowledged alerts 427 → 426, trips 1,514 → 1,519, refuels 2,930 → 2,932, issues 108 → 112, import runs 1 → 2 (both undone; none live), profiles identical. The increases are the existing specs' usual traces (parts, driver and issues journeys); the import run and the users role change left nothing behind.
- **Verify PARTIAL → fixes (2026-12-17), the developer's decisions 1a and 3a. NFR-2 is recorded as not measured:**
  - **Finding 1 (AC-11):** service-due and document-expiry alerts are stored as `"<key> <level>"`.
    - The new `lib/domain/alert-text.ts` (`alertTitle`, `alertMessage`) shows them with labels, for example "Engine oil overdue" and "Road tax expired".
    - It is used in the alerts inbox, the vehicle page's alerts section, and the driver's open-trip warnings.
    - Display only. The stored text is unchanged; changing it would need a migration and would not fix existing rows.
    - Other alert types, and titles in any other shape, are shown unchanged.
  - **Finding 3:** the undo confirmation now says that undo also deletes all alerts for the imported vehicles and parts, including acknowledged ones, and any service rules set for one of those vehicles alone. It also names the refusal conditions. Text only, no schema change.
  - **Deviation, NFR-2 not measured:** no timing run was made of a 2,000-row import, or of 500 maintenance rows against the 10 s target. Measuring it would need a timed dry run inside a rolled-back transaction on the live project. The developer chose to leave it unmeasured for this change.
  - **Evidence for 90a1ac5 (2026-12-17), on the tree with the fixes applied:**
    - `npm run build` compiled cleanly. The production server was restarted on it.
    - The read-only Playwright run, console project, 1 worker, passed **6 of 6**:
      - the new `AC-11 (010): service and document alerts read as labels, not keys`;
      - the 5 `import @dry` tests.
    - Not run, because they write to the live database: the 4 existing alerts tests and the `import @write` test. The undo dialog's wording is shown only inside that `import @write` test, so it was not checked in a browser.
    - Lint and typecheck are clean. Vitest passes 532 of 532.
  - **Re-verify finding 3 (2026-12-17):** the undo text now also names the refusal for an imported part that was used on a maintenance record (`parts_used`, 0022_import.sql:681).
- **Post-merge live-write run (2026-12-17), with the developer's go-ahead:**
  - **Server:** the production server built at 90a1ac5. It lacks only 35723d3's extra sentence in the undo text.
  - **Playwright, console project, 1 worker:** `alerts.spec.ts` and `import.spec.ts` passed **11 of 11**. These cover AC-11 (010), AC-12, AC-13, AC-14 and AC-15, the 5 `import @dry` tests, and `import @write` (import, refuse twice, Owner undo).
  - **Driver warnings, read-only check:** a throwaway test, not committed, signed in as driver1 and driver2. Their open-trip warnings read as labels ("Insurance expired", "Gearbox oil overdue", "Road tax upcoming") with no underscores.
  - **Live counts, before → after:**
    - unacknowledged alerts 426 → 424, from AC-12 and AC-15;
    - import runs 2 → 3, with no run left imported;
    - unchanged: vehicles 50, documents 151, maintenance 377, parts 88, movements 225, rules 9, trips 1,520, refuels 2,933, issues 113, profiles.
