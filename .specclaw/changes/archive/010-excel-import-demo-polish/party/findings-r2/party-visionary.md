### [BLOCK] party-visionary — The staging project becomes production the day the client's real history is imported, and the proposal never says so
**Quotes:**
> - The Supabase project `hrcymuxucnikrrfcmqgj` (eu-west-1) already serves that role.
> - **Live data.** Unlike earlier changes, the import is *meant* to write to the live project, and the demo-data fix updates live rows.
> - Any test that writes cleans up after itself, so runs can repeat on the shared live project.
**Problem:** The proposal calls one project the staging and demo project. In the same change it makes that project the home of the client's real fleet history, which is the BRD §14 "existing Excel history" import. After that, one database holds the client's real records, the `DEMO-` and `SAMPLE-` rows, and repeated e2e write-and-cleanup runs. The next likely change is the production environment, which is out of scope here. That change would have to pull real rows out from among demo and test rows, and nothing in the data marks which is which. If the client keeps using the demo URL instead, every later e2e run, seed fix and `scripts/` one-off writes to production by default. Once the Fleet Manager has entered data on top of the import, no later change can split the two cleanly. Round 2 adds support for this. party-ba's NOTE shows the artifact uses "staging" and "live" for the same project. party-security and party-architect both show that the e2e cleanup needs deletes on this project, against the "no deletes" rule. Both are merge-day symptoms of the same undecided status.
**Fix:** Decide in the proposal where the client's real Excel history goes. One option: import only the `SAMPLE-` file on this project and leave the real import to a production change. The other: declare this project production from now on, and say what that means for shared-project e2e runs and demo-data scripts.
**Status:** upheld

### [WARN] party-visionary — Making service_type human-readable turns a display label into a join key that later changes must rename in several places at once
**Quotes:**
> - The seed and the live demo rows use keys such as `brake_inspection` where a person would write "Brake inspection".
> - Service rules and maintenance records must change together, because the schedule matches on `service_type`.
**Problem:** After this change, one value does three jobs: schedules join on it, people read it, and the client types it into the Maintenance sheet. Two future changes will trip on this. First, any label fix (for example "Brake inspection" to "Brakes - inspection") becomes a data migration across rules, records and imported history. Second, the translation layer that CLAUDE.md keeps open cannot translate service types, because the English string is the key. Once real history is imported in this format, going back to keys means rewriting client data. party-architect filed the merge-day side of this (case mismatches, tests that change in the same commit). Their second fix option, keeping readable values but validating against a closed list, solves the merge-day problem. It leaves this one open, because the label is still the key.
**Fix:** Keep `service_type` as a stable key and display it through a label, either a label column or `lib/strings.ts`. The template's allowed-values list shows labels, and the check step maps them to keys.
**Status:** upheld

### [WARN] party-visionary — "Only the template changes" is false: every column lives in five places, one of them a hand-made binary
**Quotes:**
> The client's own sheet (not yet shared, BRD §10) is copied into the template once. If the client's columns turn out to differ, only the template changes, not the import pipeline.
> - **A sample import file**, `docs/samples/import-sample.xlsx`. It holds invented `SAMPLE-` vehicles, documents, history and parts, and is used by the e2e and the client demo.
> | Instructions | — | how to fill it, allowed values for every list column, date format |
**Problem:** Each template column is defined in five places:
- the template itself;
- a field in a per-sheet Zod schema;
- a key in the import function's row shape;
- possibly an entry in the Instructions sheet's allowed-values list;
- a column in the committed `import-sample.xlsx`.

The next migration that adds a vehicle or document field, or a new list value, must update all five, and nothing fails if one is missed. The committed binary sample will fall behind first, because it cannot be reviewed in a diff. The Instructions sheet's allowed values repeat lists that already exist in the database. party-ba showed that the artifact's claim is false on merge day. This finding is the ongoing cost that remains after that claim is corrected.
**Fix:** Name one source for the column and allowed-value definitions, and generate the template, the Zod schemas and the Instructions sheet from it. Generate the sample file with a script from a text fixture instead of committing a hand-edited binary.
**Status:** upheld

### [WARN] party-visionary — Imported rows carry no provenance, so a corrected re-import or an undo is impossible later
**Quotes:**
> - The data model gains at most one small audit table, `import_runs` (who, when, file name, counts). See open question 2.
> It would give a "Last imported: date, by whom, counts" panel and a way to tell imported rows apart.
> - **Re-running is safe.** Existing vehicles (by registration) and parts (by part number) are matched and **never overwritten**.
**Problem:** As described, `import_runs` holds only summary fields. No imported row points back to a run, so the table cannot "tell imported rows apart" as the proposal claims. The next likely change follows the client's real import: re-import a corrected sheet, or roll back a bad one. Both need to know which rows each run created. `created_by` cannot tell them, because the Fleet Manager also creates rows through the forms. Provenance cannot be added after the fact: rows imported before an `import_run_id` column exists can never be linked to their run. party-security's BLOCK covers the runtime side of this (an operator cannot undo a bad run). This finding covers the decision side: open question 2 cannot be postponed to a later change, because the answer is fixed by the first real import.
**Fix:** If `import_runs` is adopted, add a nullable `import_run_id` to the imported tables in the same migration. Otherwise, state plainly that imported rows cannot be told apart and the first import cannot be undone, so the developer accepts that knowingly.
**Status:** upheld

### [WARN] party-visionary — The maintenance dedupe key uses editable fields, so a later edit quietly breaks the "imports nothing" promise
**Quotes:**
> - **Re-running is safe.** ... A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
> 3. **Maintenance dedupe key.** "Identical" means same vehicle, date, type, odometer and work done.
**Problem:** Safe re-runs depend on stored maintenance rows matching the sheet exactly. After the import, the Fleet Manager can correct the "work done" text or an odometer typo on the maintenance form. A service-type rename would also change `type` values in bulk. After either, re-uploading the same sheet duplicates every edited row, and the preview reports them as new. Nothing records what the original sheet row was, so the system cannot tell an edit from a new row. party-ba and party-architect show the key is undefined and implemented twice today. This finding is about what happens after a correct implementation ships: each later change that makes maintenance records editable weakens the promise without anyone noticing.
**Fix:** Store a source-row fingerprint (for example a hash of the original sheet row) on imported records and dedupe on that rather than on editable fields. Or narrow the promise to "a re-upload before any edits imports nothing".
**Status:** upheld

### [WARN] party-visionary — A CDN tarball dependency drops out of npm audit and Dependabot, so the next SheetJS CVE will not be flagged
**Quotes:**
> **SheetJS upgrade (developer decision).** Replace `xlsx@0.18.5` (npm) with the patched 0.20.x tarball from `cdn.sheetjs.com`, pinned by exact version and integrity hash in `package-lock.json`.
**Problem:** This change exists because npm advisories caught a parser CVE in the tree. After the move, the parser for untrusted uploads is a URL dependency. Registry advisories and update bots do not match it to a version, so the next SheetJS advisory raises no alert. Every later upgrade becomes a manual job with nothing to prompt it. party-security's NOTE is about the authenticity of the first download. This finding is about how current the version stays afterwards. Pinning protects against tampering, not against staying on an old version.
**Fix:** Name who watches for new versions. Either give it an owner plus a CI check that compares the pinned version with the vendor's latest, or put a note in the README runbook.
**Status:** upheld

### [NOTE] party-visionary — The upload-check-preview-transact pipeline is built as single-use when it is one step from reusable
**Quotes:**
> ARCHITECTURE §4 assigns "Data Import | One-time Excel import" to the Manager.
> - Importing trips, refuels, issues, alerts or maintenance part lines. History arrives as costs only, and the stock ledger is not back-filled.
**Problem:** The proposal builds a general mechanism, frames it as one-time, and hard-wires it to four sheets. The next import requests, such as refuel history or part lines, would copy the whole pipeline instead of adding a sheet. party-architect's dry-run fix (one Postgres path for preview and import) strengthens this case. If each sheet's definition holds its schema, columns, checks and writer, that one function can serve every sheet without forking.
**Fix:** Structure `features/import/` as a registry of sheet definitions, following the 009 report-definition pattern, even if only four are registered now.
**Status:** upheld

### [WARN] party-visionary — Rebuttal to party-po's NOTE: dropping import_runs is cheap today and cannot be reversed after the first real import
**Quotes:**
> The data model gains at most one small audit table, `import_runs` (who, when, file name, counts).
> Without it, `audit_log` and `created_by` record who did it, but not which file.
**Problem:** party-po says the table returns little because the import is "one-time", and suggests adding it "only if the client asks". That is a reversible-default argument applied to a decision that is not reversible. If the client asks after the real history is in, the table can be created, but the rows already imported can never be linked to it. The rows that matter most for a corrected re-import or an undo are exactly those first ones. party-security's BLOCK shows a wrong file can be fully imported. Once that has happened, the one-time framing is the reason provenance is needed, not a reason to skip it. The cost of the table is small and paid once. Leaving it out is paid in full the first time an import needs to be found or reversed.
**Fix:** Decide open question 2 before the client's real import, not on demand afterwards. If the table is dropped, record that imported rows are permanently indistinguishable from form-entered ones.
**Status:** upheld
