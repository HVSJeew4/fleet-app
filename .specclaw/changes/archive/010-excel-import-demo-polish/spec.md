# Spec: Excel import, demo data, polish and staging demo (step 7)

**Change:** 010-excel-import-demo-polish
**Created:** 2026-12-16
**Source:** proposal.md, including its **Decisions** section, which wins wherever it differs from the earlier text.

## Definitions

- **Run.** One confirmed import of one file. It is recorded in `import_runs`.
- **Dry run.** The same database function as a run, with `p_dry_run = true`. It validates and counts, then raises so that its transaction rolls back, and returns the report. It writes nothing.
- **New vehicle.** A registration in the file's Vehicles sheet that does not exist in the database (compared trimmed and case-insensitive).
- **Service type key.** The stored form of a service type: lowercase words joined by underscores, for example `engine_oil`. This is 007's rule (`features/service-rules/schema.ts`: "The stored form is what maintenance records match").
- **Service type label.** How a key is shown to people: underscores become spaces and the first letter is capitalised, so `engine_oil` shows as "Engine oil".

## Functional requirements

### Parser

- **FR-1.** Replace `xlsx@0.18.5` (npm) with SheetJS **0.20.2 or later** from `cdn.sheetjs.com`, pinned to an exact version in `package.json`, with its integrity hash in `package-lock.json`.
  - Before committing, compare the tarball's sha against the checksum SheetJS publishes, and record it in the PR.
  - The 009 writers and their tests are unchanged and still pass.

### Import: template and parsing

- **FR-2.** A sheet registry (`features/import/sheets/`) defines the four data sheets: **Vehicles, Documents, Maintenance and Parts**. One definition per sheet holds:
  - its columns (header, key, required, kind, allowed values);
  - its Zod row schema.

  The template, the Instructions sheet and the parser are all generated from these definitions. Allowed values come from the same constants the forms use (`DOC_TYPES`, `PART_CATEGORIES`, the maintenance enums and their labels in `lib/strings.ts`).
- **FR-3.** `GET /app/import/template` (Fleet Manager only) returns `fleet-import-template.xlsx`.
  - It has five sheets: Instructions plus the four data sheets.
  - Each data sheet has a header row only.
  - The Instructions sheet lists, per sheet, every column with "required" or "optional", its format, and every allowed value as a label.
- **FR-4.** Parsing runs on the server only.
  - **Refuse before parsing:** anything that is not `.xlsx`, or more than **2 MB**.
  - **Read limits:** only the four data sheet names are read; `sheetRows` stops each sheet at **2,000 data rows + header**; at most **40 columns**.
  - **Refuse after reading:** a sheet over the row cap, or a header row that does not match the template exactly. The header message names the missing or extra column.
  - **Optional sheets:** a missing data sheet means "no rows". A missing Vehicles sheet with rows in the other sheets is an error, because history needs new vehicles (FR-8).
- **FR-5.** Each data row is checked with its sheet's Zod schema (CLAUDE.md rule 4). Cell types:
  - dates accept real Excel dates or `yyyy-mm-dd` text;
  - numbers accept numbers or numeric text;
  - list columns accept the label or the stored value, case-insensitive, and are stored as the value;
  - service type accepts a label or a key and is normalised to a key with 007's normaliser.

  Every error is reported as `{sheet, row (1-based, as Excel shows it), column header, message}` in plain English, from `lib/strings.ts`.

### Import: database

- **FR-6.** Migration 0022 adds:
  - **`import_runs`:** UUID PK, `file_name`, `status` (`imported` or `undone`), `counts jsonb`, `undone_at`, `undone_by`, and the standard audit columns.
    - RLS is enabled.
    - Select is for the Owner and Fleet Manager.
    - Insert is for the Fleet Manager only, with `status = 'imported'` (`fn_import` runs as the caller).
    - There are no update or delete policies: only `fn_undo_import` (definer) changes a run.
  - **`import_run_id uuid null references import_runs`** on `vehicles`, `vehicle_documents`, `maintenance_records` and `parts`, each indexed.
  - **A guard trigger on those four tables.**
    - A non-null `import_run_id` is accepted on insert only when it equals the transaction-local setting `app.import_run_id`, which only `fn_import` sets.
    - `import_run_id` can never be changed by an update.

    So no form or direct API call can tag a row into a run, and an undo can never delete rows that the run did not create.
- **FR-7.** `fn_import(p_file_name text, p_sheets jsonb, p_dry_run boolean) returns jsonb`. It is `security invoker`, so the caller's RLS applies.
  - **Caller.** An active Fleet Manager, otherwise 42501.
  - **Checks.** It validates **every row itself**, whatever the caller checked:
    - the allowed keys per sheet;
    - required fields;
    - enum and list values;
    - text lengths and number ranges matching the table constraints;
    - the 2,000-row cap per sheet;
    - the match rules (FR-8).

    It collects all errors rather than stopping at the first.
  - **Report.** It returns `{ok, errors[], counts{sheet: {new, skipped, warnings}}, warnings[]}`.
  - **Dry run** (`p_dry_run = true`): it does the work, then raises a private SQLSTATE that it catches itself, so nothing persists. It returns the report.
  - **Real run** (`p_dry_run = false`): with any error, it writes nothing and returns `ok: false`. With none, it creates an `import_runs` row and inserts every row stamped with its id, in one transaction.
- **FR-8. Match rules.**

  | Sheet | Rule |
  |---|---|
  | Vehicles | A registration that already exists is an **error**. Two rows with the same registration in the file are an error. A VIN that already exists, or appears twice, is an error. |
  | Documents | The registration must be a new vehicle in the same file, otherwise an error. Two rows with the same (registration, type, reference, expiry) are an error. |
  | Maintenance | The registration must be a new vehicle in the same file, otherwise an error. The service type must match a service rule that applies to the vehicle (vehicle-type rule; a vehicle-level rule cannot exist yet for a new vehicle), otherwise an error. It is required when the type is `service`. |
  | Parts | A part number that already exists is **skipped**, counted, and listed as a warning that names any differing field. It is never updated. Two rows with the same part number in the file are an error. A part without a part number is always new. |

- **FR-9. Odometer.**
  - A new vehicle's odometer must be at least the highest `odometer_km` in its Maintenance rows. Otherwise each offending Maintenance row is an error.
  - The import never changes an existing vehicle's odometer.
- **FR-10. Derived state.**
  - Rows go in through ordinary inserts, so the existing triggers apply:
    - parts opening stock goes to the ledger (`fn_parts_opening_balance`);
    - document expiry alerts are raised;
    - each maintenance insert recomputes the vehicle's service status (`recalc_service_status`).
  - Maintenance rows are inserted **oldest first per vehicle**, by (date, odometer).
  - `recalc_service_status` picks the latest record (`order by date desc, odometer_km desc`), so the final schedule does not depend on row order. pgTAP asserts this with an unsorted input.
- **FR-11.** `fn_undo_import(p_run_id uuid) returns jsonb`.
  - **Caller.** An active Owner, otherwise 42501.
  - It is `security definer`, because 0009 dropped delete policies, with a fixed `search_path`.
  - **Refused (P0001)** when the run is not `imported`, or when anything outside the run depends on its rows. Each case is named in the message:
    - a trip, refuel or issue on one of its vehicles;
    - a maintenance record that is not from this run on one of its vehicles;
    - a maintenance line using one of its parts;
    - a stock movement on one of its parts other than the opening balance.
  - **Otherwise it deletes, in one transaction,** the run's rows and the rows derived from them:
    - for its vehicles: `service_status` and `alerts`, then documents and maintenance records, then the vehicles;
    - for its parts: their opening-balance stock movements and low-stock alerts, then the parts.

    It sets the run to `undone` and returns the counts removed.
  - Because history is only for new vehicles (FR-8), an import never replaces an existing document and never posts a movement to an existing part. So undo has nothing to restore and no reversing entries to write. Deleting the run's own opening balances is exact.
- **FR-12.** Execute on both functions is revoked from `public` and `anon` and granted to `authenticated`. The role checks are inside the functions.

### Import: console

- **FR-13.** `/app/import` is for the Fleet Manager. Other console roles are sent to `/app/dashboard`, and drivers to `/driver`, as everywhere else. It shows:
  - **Download template** (FR-3);
  - a file input and a **Check file** button. It runs the server action: parse → Zod → `fn_import(dry_run = true)`;
  - the **preview**:
    - counts per sheet;
    - an error table (sheet, row, column, message), with the first 200 errors shown and the total stated;
    - a warnings table;
  - an **Import** button, enabled only when the preview has no errors. It asks for the **same file again** (the file is never stored, and rows never come back from the browser) and runs parse → Zod → `fn_import(dry_run = false)`;
  - after a run: counts created, with links to the Vehicles and Parts lists;
  - **Recent imports:** the last 10 runs, with date, who, file, counts and status. The Owner sees an **Undo** button on `imported` runs, with a confirm dialog.

  The Owner can open `/app/import` to see runs and undo them, but cannot upload.
- **FR-14.** Server actions accept a request body up to 2 MB (`serverActions.bodySizeLimit`). A larger file is refused by FR-4 with a clear message, not a framework error.
- **FR-15.** `npm run sample:import` (a Vitest-driven generator) generates `docs/samples/import-sample.xlsx` from `docs/samples/import-sample.json`, using the same column definitions.
  - The sample has 3 `SAMPLE-` vehicles, documents for each, 6 maintenance rows (some services, some repairs, unsorted dates) and 4 parts (one has a part number that already exists in the demo data, so it is skipped with a warning).
  - The generator takes a prefix, so the e2e can make unique copies. A normal Vitest run fails if the committed file differs from the fixture.

### Polish

- **FR-16. Service type labels.** Every screen that shows a service type key shows its label instead:
  - service rules list and form hint;
  - Services section;
  - maintenance list, detail and form options;
  - 009 report cells;
  - the vehicle report.

  One helper (`serviceTypeLabel`) is used everywhere. Exports keep the label in the cell. Stored data is unchanged.
- **FR-17. Users** (`/app/users`), Owner and Fleet Manager:
  - **List.** Profiles with name, email, role, active, phone. RLS already hides Owners from the Fleet Manager.
  - **Change role** and **deactivate or reactivate**, through server actions with Zod.
  - **Add person.** Links an auth user who was created in the Supabase dashboard (Authentication → Add user): enter email, full name, role and phone. `fn_add_profile(p_email, p_full_name, p_role, p_phone)` (security definer) finds the auth user by email. It refuses when there is no such user, when they already have a profile, or when the role breaks FR-18.
  - There is **no invite**, and no service-role key in the app.
- **FR-18. Role ceiling.** Enforced in Postgres by a `before update` trigger on `profiles` and inside `fn_add_profile`:
  - only an Owner can set `role = 'owner'`, or change or deactivate a profile whose role is `owner` (RLS already does this for the Fleet Manager, and the trigger makes it hold for any path);
  - nobody can change their own role or `is_active`;
  - at least one active Owner must remain after any update.
- **FR-19. Nav.**
  - **Import** and **Users** become built.
  - **Trips and fuel** points to `/app/reports/trips` and becomes built. `/app/trips` redirects there.
  - Import is shown to the Fleet Manager and Owner only.

### E2E and stability

- **FR-20.** `tests/e2e/import.spec.ts`:
  - template download (5 sheets, headers match);
  - a file with errors shows them, and `import_runs` gains nothing;
  - the unique-prefix sample checks clean, imports, and shows the created counts;
  - the vehicles and part are visible, and the part's stock equals its opening stock;
  - checking the same file again shows "already exists" errors;
  - the Owner undoes the run and the vehicles are gone;
  - the Editor is sent away from `/app/import`.
- **FR-21.** `tests/e2e/users.spec.ts`:
  - the Fleet Manager sees no Owner rows;
  - the Fleet Manager changes a driver's phone-less test profile role and back;
  - the Fleet Manager cannot change their own role (the control is absent).

  It runs on a dedicated fixture profile and puts back every value it changed.
- **FR-22.** The three specs that timed out in 008's slow run get waits tied to state, not timing:
  - 007 alerts AC-15;
  - 004 maintenance AC-14+17 and AC-15.

  The full suite passes in one serial run against a production build.

### Staging

- **FR-23.** `README.md` gains a **Deploy (staging)** section:
  - env vars (name, where to find it, client or server);
  - Vercel project settings (EU region `fra1`, Node version, build command);
  - how to apply migrations;
  - the SheetJS CDN note: where to watch for advisories, and how to upgrade.
- **FR-24.** `docs/DEMO.md` is a one-page script of the BRD §13 journeys on the demo data, with the demo accounts listed by role (no passwords).
- **FR-25.** A production build with production env succeeds (`npm run build`). Creating the Vercel project and deploying are left to the developer.

## Non-functional

- **NFR-1.** The service-role key appears in no file under `app/`, `features/`, `components/` or `lib/` except the existing server-only client. A grep test enforces it.
- **NFR-2.** A dry run plus a real run of the 2,000-row-per-sheet worst case completes inside a server-action request. A pgTAP or timing check on 500 maintenance rows completes in under 10 s on the live project.
- **NFR-3.** All text is in `lib/strings.ts`. There are no hex colours. Status colours follow the UI rules.
- **NFR-4.** Every live write needs the developer's go-ahead, with snapshots before and after:
  - applying 0022 and 0023;
  - the e2e import and undo runs.

## Acceptance criteria

- **AC-1.** The SheetJS version is ≥ 0.20.2 from the CDN, with the checksum verified. The 009 export tests and `reports.spec.ts` pass unchanged.
- **AC-2.** The template download has Instructions plus four sheets, and its headers equal the registry's columns. Its Instructions sheet lists every doc type and part category label.
- **AC-3.** pgTAP: a Fleet Manager dry run of a valid payload returns `ok`, the right counts, and leaves every table unchanged.
- **AC-4.** pgTAP: a real run inserts the rows stamped with one `import_run_id`, posts each new part's opening stock to the ledger, and recomputes the new vehicles' service status. The final status is the same for sorted and unsorted maintenance rows.
- **AC-5.** pgTAP: each rule in FR-8 and FR-9 produces its error. A payload with an unknown key, a bad enum or 2,001 rows is refused, and nothing is written.
- **AC-6.** pgTAP:
  - an Editor, an Owner or a driver calling `fn_import` gets 42501;
  - anyone but the Owner calling `fn_undo_import` gets 42501;
  - `anon` cannot execute either.
- **AC-7.** pgTAP: undoing a run removes exactly its rows and derived rows, and nothing else (counts before and after). Undo is refused when a trip exists on one of its vehicles. A second undo is refused.
- **AC-8.** pgTAP for FR-18:
  - a Fleet Manager cannot set `owner`;
  - an Owner cannot demote or deactivate themselves;
  - the last active Owner cannot be demoted by another Owner;
  - `fn_add_profile` refuses an unknown email and an existing profile.
- **AC-9.** E2E FR-20 passes, and the run it creates is undone at the end, leaving the vehicle and part counts as they were.
- **AC-10.** E2E FR-21 passes.
- **AC-11.** No screen shows a raw service type key. The 009 maintenance report and the expiry calendar show "Brake inspection", not `brake_inspection`. An e2e assertion covers this.
- **AC-12.** The nav shows no "soon" items for the Fleet Manager. Trips and fuel opens the Trips report.
- **AC-13.** Lint, typecheck, Vitest, `db:test`, `npm run build` and the **full** e2e suite (serial, production build) all pass. The NFR-1 grep test passes.
- **AC-14.** The README staging section and `docs/DEMO.md` exist and name every env var the app reads (`lib/env.ts`).

## Edge cases

- **EC-1.** An empty file (headers only) gives "Nothing to import"; the Import button stays disabled.
- **EC-2.** A row that is blank in every column is ignored. A partly blank row is validated.
- **EC-3.** Excel stores a date as a number. A date cell formatted as text in `dd/mm/yyyy` is an error that names the expected format; the import never guesses between day-first and month-first.
- **EC-4.** Leading and trailing spaces are trimmed. Text over the column's max length is an error, not truncated.
- **EC-5.** A formula cell is read as its cached value. A text cell starting with `=` is stored as typed; exports escape it (`escapeFormula`, 009).
- **EC-6.** Between the dry run and the real run, another user creates the same registration. The real run re-checks and refuses with the same error, because the function is the single source of truth.
- **EC-7.** The Owner undoes a run while a driver is mid-trip on one of its vehicles. The trip exists, so undo is refused (FR-11).
- **EC-8.** A Maintenance row's service type matches no rule for that vehicle type. It is an error that lists the available service types as labels.
