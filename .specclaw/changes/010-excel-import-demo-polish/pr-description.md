# 010: Excel import, Users page, demo polish and staging docs

> **Stacked on the 009 PR** (`specclaw/009-list-reports-export`), which sits on 008, 007, 006, 005, 004 and 003. Review this PR against the 009 branch. Once the PRs below it merge, it will be re-pointed at `main`.

## What it does

This is build plan step 7, the last step before the client demo. It does four things:

- adds a one-time Excel import, so the Fleet Manager's existing spreadsheet can be loaded (BRD §11, §14);
- moves the spreadsheet library to a patched version;
- adds a Users page and finishes the remaining "soon" nav items;
- documents the staging deployment and the demo.

### 1. SheetJS upgrade (security)

`xlsx` 0.18.5 from npm has two flaws when it *reads* crafted files:

- CVE-2023-30533, prototype pollution;
- CVE-2024-22363, a regular-expression DoS.

An import parses files that users upload, so this PR replaces it with **0.20.3 from `cdn.sheetjs.com`**. The version is pinned exactly and the tarball's sha512 was compared. It is the same API, and the 009 export code and tests pass unchanged.

### 2. Excel import (`/app/import`)

**Who can use it:**

| Role | Access |
|---|---|
| Fleet Manager | Uploads |
| Owner | Sees past runs and can undo them, but cannot upload |
| Editor | Sent to the dashboard |
| Driver | Sent to `/driver` |

**The template.** **Download template** gives `fleet-import-template.xlsx`, which has an Instructions sheet plus four data sheets: Vehicles, Documents, Maintenance and Parts.

- The headers come from one sheet registry (`features/import/sheets/`), so the template, the parser and the checks cannot drift apart.
- The Instructions sheet lists every allowed value.

The client's own sheet has not been shared yet (BRD §10). It will be copied into the template once.

**Check, then import:**

1. **Check file.** The file is parsed on the server only, through these steps:
   - size and zip guards: `.xlsx` only, at most 2 MB, a bounded zip directory, at most 2,000 rows per sheet;
   - one Zod schema per sheet;
   - `fn_import` with `dry_run = true`. It does the real work in a transaction and then rolls it back.

   The preview shows counts per sheet, an error table (sheet, row, column, message in plain English; the first 200, with the total stated) and warnings. Nothing is saved.
2. **Import.** This is enabled only when the preview has no errors. It asks for the same file again, because the file is never stored and rows never come back from the browser. It then runs the same pipeline with `dry_run = false`, all or nothing, in one transaction.

**Match rules** (enforced in Postgres):

- A registration that already exists is an error. So is a VIN that already exists, or a duplicate within the file.
- Documents and maintenance history may only belong to vehicles that are new in the same file, so an import never touches an existing vehicle's records.
- A part number that already exists is **skipped**, with a warning that names any field that differs. It is never overwritten.
- A new vehicle's odometer must be at least its highest maintenance reading.

**Derived state.** Rows go in through ordinary inserts, so the existing triggers do the business work (CLAUDE.md rule 3):

- a new part's opening stock goes to the stock ledger;
- document expiry alerts are raised;
- service status is recomputed after each maintenance row.

**Undo (Owner only).** **Recent imports** lists the last 10 runs. **Undo** removes exactly one run's rows and the rows derived from them:

- stock opening balances;
- service status;
- alerts, including acknowledged ones;
- service rules set for one of those vehicles alone, which go by cascade.

Undo is refused, with a named reason, if anything else now depends on those rows:

- a trip, refuel or issue;
- a later maintenance record;
- a part used on a maintenance record;
- a later stock movement.

The confirmation dialog says all of this.

**Sample data.**
- `docs/samples/import-sample.xlsx` is generated from `import-sample.json` by `npm run sample:import`.
- It holds 3 `SAMPLE-` tractors, 4 documents, 6 maintenance records and 3 parts. One of the parts already exists, so the demo shows the "skipped" warning.

### 3. Users and polish

- **Users** (`/app/users`, Owner and Fleet Manager):
  - list people, change their role, and deactivate or reactivate them;
  - **Add person** links a login already created in the Supabase dashboard. It finds the login by email through `fn_add_profile`.
  - There is no invite flow and no service-role key in the app.
- **Role ceiling, in Postgres** (a trigger on `profiles`, and inside `fn_add_profile`):
  - only an Owner can grant or change the Owner role;
  - nobody can change their own role or active flag;
  - at least one active Owner always remains, including on delete.
- **Readable labels:**
  - Service type keys show as labels everywhere: tables, forms, reports and Excel and CSV exports. `brake_inspection` reads "Brake inspection".
  - Service-due and document-expiry **alert titles** read the same way: "Engine oil overdue", "Road tax expired". This is done on display only, so alerts already stored are covered too. See *Known and declared*.
- **Nav:**
  - no "soon" items remain;
  - **Trips and fuel** opens the Trips report, and `/app/trips` redirects there;
  - **Import** and **Users** are built.

### 4. Staging and demo docs

- The **README** has a new *Deploy (staging)* section. It covers:
  - every env var, with its source and who can see it;
  - Vercel settings (`fra1`, Node 22);
  - Supabase redirect URLs;
  - how to apply migrations;
  - how to watch for SheetJS releases.

  The stale status, database and scripts tables were refreshed.
- **`docs/DEMO.md`** walks through the four BRD §13 journeys on the demo data, with the accounts listed by role and no passwords.
- Creating the Vercel project and deploying are left to the developer.

## Database (both migrations applied live, with snapshots before and after)

**0022, import:**
- Adds the `import_runs` table. RLS is on: the Owner and Fleet Manager can read it, the Fleet Manager can insert, and nobody can update or delete.
- Adds `import_run_id` to vehicles, documents, maintenance records and parts.
- Adds a **guard trigger**: a run id can only be set on insert, and only by `fn_import`. So no form or API call can tag a row into a run, and undo can never delete rows the run did not create.
- `fn_import` is `security invoker`, so RLS applies and no service role is used. It re-checks every row itself, whatever the browser sent.
- `fn_undo_import` is `security definer`, Owner only, with a fixed `search_path`.

**0023, user admin:**
- Adds the `fn_guard_profile_change` trigger and `fn_add_profile`, both `security definer`.
- The anon role cannot execute `fn_add_profile`, and signed-in users cannot call the trigger function directly.

**Rows changed by the applies:** none. The types were regenerated.

## Tests

| Check | Result |
|---|---|
| `npm run lint` | clean |
| `npm run typecheck` | clean |
| `npm test` (Vitest) | 532 of 532. New tests cover the registry, cell parsing and dates, zip guard, parser, sample workbook, report text, import and user actions, service type and alert labels, and the NFR-1 guard (no service-role key outside the server client). |
| `npm run db:test` (pgTAP, live, rolled back) | 451 of 451. New suites: `160_import.sql` (63 assertions) and `170_users.sql` (27). |
| `npm run build` | OK |
| Playwright, full suite (production build, serial), at `73fa4fc` | 79 passed, 0 failed, 41 skipped (22.0 min) |
| Playwright, read-only, after the verify fixes | 6 of 6: the new alert-label check and the five read-only import tests |

The 41 skips are by design: each journey runs on either the console project or the phone project, and is skipped on the other.

These live journeys are new or were changed:
- `import.spec.ts`: import the sample, refuse it twice, then undo it as the Owner.
- `users.spec.ts`: role changes, with the original roles put back at the end.
- The alerts and maintenance specs now wait for state, not for time.

Live counts across the full gate were as expected: the import run was undone and roles were restored. The details are in `status.md`.

**Verify: PARTIAL, with no code defects.** An independent verifier ran twice.

- **First pass:**
  - Alert titles still showed raw keys. **Fixed.**
  - The undo dialog did not say everything it deletes. **Fixed.**
  - NFR-2 timing was not measured. **Recorded as a deviation** (below).
- **Re-verify at `90a1ac5`:**
  - AC-11 is met in source on every screen that shows an alert.
  - It found one missing refusal case in the undo text. **Fixed.**

The verdict stays PARTIAL only because of NFR-2. See `verify-report.md`.

## Known and declared

- **NFR-2 was not measured, by the developer's decision.** It requires a 2,000-row-per-sheet import to finish within one request, and 500 maintenance rows in under 10 s. No timing run was made. If the target matters for the demo, do one timed dry run on the live project first. It can be rolled back.
- **The alert-title fix is display-only.** The database still stores `engine_oil overdue`. Any new screen or export that reads `alerts.title` must use `alertTitle()` (`lib/domain/alert-text.ts`).
- **Not re-run after the verify fixes,** because they write to the live database:
  - the four existing alerts journeys;
  - the import journey that writes. It is the only place the new undo wording is shown in a browser.
  - the driver's open-trip warnings with the new labels. No journey covers this display.

  All of these passed in the full gate before the fixes.
- **Minor gaps:**
  - the import result has no per-sheet warnings count (FR-7 asks for one);
  - the zip guard trusts the sizes the archive declares;
  - sorted versus unsorted maintenance input (AC-4) is tested on unsorted input only;
  - pgTAP has no assertion for an existing VIN, or for the same VIN twice in one file.
- **The Users page uses Demo Driver C as its test account,** because creating a dedicated login needs the Supabase dashboard.

## Not in this PR

- Creating the Vercel project and deploying to staging.
- The client's real spreadsheet, which is not yet shared. It will be mapped into the template.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
