# Design: Excel import, demo data, polish and staging demo (step 7)

**Change:** 010-excel-import-demo-polish
**Spec:** spec.md (FR-1 … FR-25, AC-1 … AC-14)

## Approach

The order follows the proposal's cut line. The **core** comes first: the parser upgrade, then the import (two migrations' worth of SQL, the sheet registry, the page), then service type labels. **Users, nav, stability and staging docs** follow, and can slip without blocking the import.

Business rules live in Postgres (CLAUDE.md rule 3: "Critical business rules live in Postgres functions/triggers … UI never duplicates them"). The TypeScript side only turns cells into typed JSON. `fn_import` alone decides what is valid, new, skipped or an error, for both the preview and the import. That closes the architect and security BLOCKs from the party review.

## Decisions

### D1. One registry of sheet definitions (FR-2)

`features/import/sheets/{vehicles,documents,maintenance,parts}.ts` each export a `SheetDef`:

```ts
interface ImportColumn {
  header: string;          // shown in the template, from lib/strings.ts
  key: string;             // JSON key sent to fn_import = table column
  required: boolean;
  kind: 'text' | 'int' | 'number' | 'date' | 'list' | 'service_type';
  max?: number;            // text length, mirrors the table constraint
  values?: readonly { value: string; label: string }[]; // for 'list'
  help?: string;           // format hint for the Instructions sheet
}
interface SheetDef { name: string; columns: readonly ImportColumn[]; }
```

`registry.ts` lists the four definitions in write order: Vehicles, Parts, Documents, Maintenance. Three things are built from the registry:

- **`template.ts`** builds the template workbook, including the Instructions sheet's allowed values, with the 009 `writeXlsx` primitives.
- **`schema.ts`** builds one Zod row schema per sheet from its columns. A `list` column accepts the label or the value, case-insensitive, and outputs the value. A `service_type` column uses 007's normaliser (`features/service-rules/schema.ts`), so "Engine oil" becomes `engine_oil`.
- **`parse.ts`** maps headers to columns.

The list values come from the constants the forms already use (`DOC_TYPES`, `PART_CATEGORIES`, the maintenance enums and their `strings` labels), so a new enum value flows through without a second edit. A Vitest test asserts that each `list` column's values equal the database enum in `lib/database.types.ts`, so drift fails a test instead of failing at runtime.

The proposal's "five places per column" becomes two: the registry, and the function's per-sheet key list. pgTAP and a Vitest test hold both against the same fixture (`docs/samples/import-sample.json`).

### D2. Upload pipeline (FR-4, FR-5, FR-13, FR-14)

The server action `checkImport(formData)` / `runImport(formData)` in `features/import/actions.ts` runs these steps:

1. **`requireRole(['fleet_manager'])`.**
2. **File checks before parsing.** The file must be under 2 MB and named `*.xlsx`.
3. **Inflated-size check: `zip-guard.ts`.**
   - It is about 40 lines and needs no new dependency. It reads the zip's End-of-Central-Directory record and central directory, sums the entries' *uncompressed* sizes, and refuses above **50 MB** or **200 entries**.
   - SheetJS inflates every part of the zip it needs, so this is the zip-bomb bound the security review asked for. `sheetRows` alone only stops row parsing.
4. **SheetJS read.** The call is `read(buf, { type: 'buffer', sheets: [4 names], sheetRows: 2001, cellDates: true, cellFormula: false, cellHTML: false, dense: true })`.
5. **Header check.** For each sheet, the header row must equal the registry's headers exactly (trimmed, case-insensitive). Then the row cap and the 40-column cap are checked.
6. **Row conversion.** Each row becomes `{ _row: excelRowNumber, ...cells }`, with blank rows dropped (EC-2), and is put through the Zod row schema.
   - Zod errors are collected with sheet, row and column header.
   - If any exist, the function is **not** called and the Zod errors become the preview.
7. **The database call.** `supabase.rpc('fn_import', { p_file_name, p_sheets, p_dry_run })` runs with the user's session. Its report is returned as-is.

`runImport` repeats steps 1–7 on the re-uploaded file with `p_dry_run = false`. Nothing from the browser except the file is trusted, and the preview result is never posted back. `next.config.ts` sets `experimental.serverActions.bodySizeLimit = '2mb'`. A file over that limit gets a typed message, because the client component checks `file.size` before submitting.

### D3. `fn_import` (FR-7 … FR-10)

`p_sheets` has this shape:

```json
{ "vehicles": [ { "_row": 2, "registration_no": "...", ... } ],
  "documents": [...], "maintenance": [...], "parts": [...] }
```

The function is `security invoker` with a fixed `search_path`. It runs in three phases.

1. **Validate (no writes).**
   - Per sheet: an allowed-keys list (the same pattern as `fn_save_maintenance`), required fields, and casts done one field at a time inside `begin … exception` blocks, so each bad value adds `{sheet,row,column,message}` instead of aborting.
   - Then the cross-row rules from FR-8 and FR-9, done in set-based SQL over the validated rows. The comparisons are `lower(btrim(registration_no))`, the existing registrations, VINs and part numbers, the service rules for each new vehicle's `vehicle_type`, and the maximum odometer per vehicle.
   - Errors go into a `jsonb` array, and processing continues.
2. **Write.** This only happens when there are no errors.
   - It inserts the `import_runs` row and calls `set_config('app.import_run_id', run_id, true)`.
   - Then it inserts vehicles, parts, documents, and maintenance **ordered by vehicle, date, odometer**. Each row is stamped with the run id.
   - Triggers do the rest: audit fields, the opening-balance ledger, document expiry alerts, `recalc_service_status` per maintenance insert. `recalc_service_status` picks the latest record by date (0004), so the final state does not depend on row order (FR-10).
3. **Dry run.**
   - Phase 2 runs inside `begin … raise exception using errcode = 'P0D01' … exception when sqlstate 'P0D01' then null; end`. The subtransaction rolls back, but any check constraint or trigger failure still surfaces in the preview as a top-level error (EC-6).
   - Each phase-2 insert is wrapped so a constraint error maps back to its sheet and row.

**Counts** are reported per sheet as `new`, `skipped` (parts that already exist) and `warnings`. Warnings name the differing fields for a skipped part.

**Caller.** The function opens with `auth_is_active() and auth_role() = 'fleet_manager'`, otherwise 42501. RLS then also applies to every insert: the Fleet Manager has insert on all four tables (0007/0009) and on `import_runs` (D4).

### D4. `import_runs` and the stamp guard (FR-6)

The table has the standard columns plus `file_name text not null check (length ≤ 255)`, `status text not null check in ('imported','undone')`, `counts jsonb not null`, `undone_at` and `undone_by`. The policies are:

- select for the Owner and Fleet Manager;
- insert for the Fleet Manager with `status = 'imported'`.

The guard is a `before insert or update` trigger, `fn_guard_import_run_id()`, on the four tables:

- on insert, `new.import_run_id` must be null or equal `current_setting('app.import_run_id', true)::uuid`;
- on update, `new.import_run_id is not distinct from old.import_run_id`, otherwise 42501.

The setting is transaction-local, and only `fn_import` sets it. A client cannot set it through PostgREST in the same transaction as an insert, because each PostgREST request is its own transaction and `set_config` is not callable as an RPC with this effect. The guard therefore holds.

### D5. `fn_undo_import` (FR-11)

It is `security definer` with `search_path = public, pg_catalog`, and starts with an Owner check.

1. Lock the run with `for update`.
2. Refuse unless the status is `imported`.
3. **Dependency checks**, each raising P0001 with a message naming the case and a count:
   - trips, refuels or issues on the run's vehicles;
   - maintenance records not from this run on the run's vehicles;
   - `maintenance_parts` using the run's parts;
   - `stock_movements` on the run's parts whose `source <> 'opening_balance'`.
4. **Delete, in this order:**
   - alerts whose `vehicle_id` is a run vehicle, or whose source is a run part's low-stock alert;
   - `service_status` for the run's vehicles (cascade would also do this, but it is explicit for the count);
   - the run's maintenance records and documents;
   - the opening-balance `stock_movements` of the run's parts;
   - the run's parts and vehicles.
5. Update the run to `undone`.
6. Return the counts.

The ledger is append-only under RLS (0009), and this function is the one deliberate exception. It can only reach rows stamped by `fn_import` (D4) and their own opening balances. A comment says so, and the pgTAP suite proves that nothing else changes.

### D6. Users: role ceiling and adding a person (FR-17, FR-18)

**Migration 0023** adds `fn_guard_profile_change()`, a `before update` trigger on `profiles`. It is security definer, because it must count owners that the caller cannot see.

- When `auth.uid() = old.id`: `new.role` and `new.is_active` must equal the old values (no self-change).
- When `new.role = 'owner'` or `old.role = 'owner'` and the row changes: the caller must be an active Owner.
- **Last active Owner:** when `old.role = 'owner' and old.is_active` and the update would remove an active owner, refuse if `count(active owners) = 1`.

RLS already blocks a Fleet Manager from Owner rows (0007 `profiles_fm_*`), and the trigger makes the rule hold for any path, including future definer functions.

**`fn_add_profile(p_email, p_full_name, p_role, p_phone)`.** It is security definer.

- **Caller:** an active Owner or Fleet Manager. A Fleet Manager cannot add `owner`.
- **Lookup:** `select id from auth.users where lower(email) = lower(p_email)`. It refuses if that returns nothing, if a profile already exists, or if the full name is empty.
- **Insert:** it inserts the profile with `created_by = auth.uid()`.
- **Grants:** revoked from `public` and `anon`, granted to `authenticated`.

**The page** is `app/app/users/page.tsx` with `features/users/{queries,actions,schema}.ts` and components:

- a table;
- a role select and an active switch per row. Neither control appears on the caller's own row, nor on Owner rows for a Fleet Manager;
- an "Add person" dialog with help text: "Create the login first in Supabase → Authentication → Add user, then add the person here."

The actions use Zod and `requireRole(['owner','fleet_manager'])`, and update through RLS. Postgres errors map to `strings.users.errors.*`.

### D7. Service type labels, not a data rename (FR-16) — deviation from the proposal

The proposal planned to rename the stored demo service types to readable text. Planning found that 007 made the key form deliberate. `features/service-rules/schema.ts` says: "The stored form is what maintenance records match". The rule form also normalises "Engine oil" to `engine_oil`, and its help text in `lib/strings.ts` asks for underscores.

Renaming stored values would fight that convention for every new rule. So:

- `lib/domain/service-type.ts` exports `serviceTypeLabel(key)`: underscores become spaces and the first letter is capitalised. It is the inverse of the existing normaliser.
- Every place that renders a service type uses it: the rules table, the Services section, the maintenance table, detail and form option labels, the 009 maintenance and expiry report columns (a new `ColumnKind 'service_type'` in `formatCell` and `cellFor`), and the vehicle report.
- **No live data update, no script, no reverse script.** The security WARN about the update script's atomicity no longer applies, because the script does not exist.
- The import accepts either form (D1).
- Alert titles stored as text by `recalc_service_status` ("engine_oil overdue") are database text. They are left as they are in 010 and listed under Risks.

This needs the developer's confirmation. It is raised in the plan summary.

### D8. Nav (FR-19)

In `nav-config.ts`:

- `import` and `users` become `built: true`;
- import's roles are `owner` and `fleet_manager`;
- `trips` gets `href: '/app/reports/trips'` and `built: true`.

`app/app/trips/page.tsx` redirects to `/app/reports/trips`, for old links. The 008 nav e2e assertion is updated in the same commit.

### D9. Sample file and deterministic e2e (FR-15, FR-20)

**The fixture.** `docs/samples/import-sample.json` is the readable source.

**The generator.** `features/import/sample.ts` exports `buildSampleWorkbook(fixture, prefix): Buffer`, using `template.ts` and filling rows. It is used in three places:

- `features/import/sample.gen.test.ts`, a Vitest file, because Vitest already resolves the `@/` aliases and there is no `tsx` here. With `WRITE_IMPORT_SAMPLE=1` it writes `docs/samples/import-sample.xlsx`, through `npm run sample:import`. On a normal run it parses the committed file and fails if its content differs from the fixture, so the binary cannot drift. **No new dependency** is added;
- the same test's round trip: build, then parse, then compare to the fixture;
- the Playwright spec, which writes a temporary file with prefix `SAMPLE-<6 hex>-` and uploads it with `setInputFiles`.

**The e2e** asserts the reported created counts, which do not depend on database state. It then undoes the run as the Owner through the UI, and checks the counts went back. Cleanup is the product's own undo, so no ad-hoc deletes. An `afterAll` hook undoes any run the test created, in case it failed midway.

### D10. SheetJS swap (FR-1)

- The dependency becomes `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`, or the newest 0.20.x listed at `cdn.sheetjs.com` at build time.
- After `npm install`, compare the lockfile `integrity` against the sha the CDN lists for that tarball, and record both in the PR.
- The export code does not change: the import path is the same, and the 0.20 API keeps `read`, `write` and `utils`.
- `README` gets the advisory-watch note (FR-23).

### D11. Stability of older specs (FR-22)

These specs wait on state instead of timeouts:

- **alerts AC-15:** wait for the acknowledged alert's row to disappear or change state, using `expect.poll` on the row count.
- **maintenance AC-14+17:** wait for the stock cell to show the expected value after each save, instead of relying on navigation timing.
- **maintenance AC-15:** wait for the filter's URL and the "Showing" count.

These are the specs named in 008's verify report. No other spec changes unless the full run shows another timing-dependent failure, which would be logged in status.md.

### D12. Staging docs (FR-23 … FR-25)

**README:**
- the env var table from `lib/env.ts`, plus server-only `SUPABASE_SERVICE_ROLE_KEY` (used by `lib/supabase/admin.ts` only), plus `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` for the scripts;
- Vercel: framework Next.js, region `fra1`, build `npm run build`, Node 22;
- migrations: `supabase db push`, or `npm run db:apply` where Postgres is unreachable;
- the SheetJS note.

**`docs/DEMO.md`:** the BRD §13 journeys as numbered steps, naming the demo accounts by role.

## Data model changes

**0022_import.sql:**
- new table `import_runs`, with RLS and policies;
- the `import_run_id` column and index on 4 tables;
- the `fn_guard_import_run_id` trigger on 4 tables;
- `fn_import`;
- `fn_undo_import`;
- grants.

**0023_user_admin.sql:**
- the `fn_guard_profile_change` trigger;
- `fn_add_profile`;
- grants.

The developer approved the data-model change (proposal Decisions, item 2). The profile guard adds no columns. Each migration header gives the reverse SQL.

## File map

| Area | Files |
|---|---|
| DB | `supabase/migrations/0022_import.sql`, `0023_user_admin.sql`; `supabase/tests/160_import.sql`, `170_users.sql` |
| Import | `features/import/{sheets/*.ts, registry.ts, schema.ts, parse.ts, zip-guard.ts, template.ts, sample.ts, actions.ts, queries.ts}` + tests; `features/import/components/{upload-form, preview, runs-table, undo-button}.tsx`; `app/app/import/page.tsx`, `app/app/import/template/route.ts` |
| Samples | `docs/samples/import-sample.json`, `docs/samples/import-sample.xlsx`, `package.json` script `sample:import` |
| Labels | `lib/domain/service-type.ts` (+test); `features/service-rules/components/*`, `features/maintenance/components/*`, `features/reports/{definitions/types.ts, definitions/maintenance.ts, definitions/expiry.ts, components/report-table.tsx, export/to-cells.ts}`, `app/app/reports/vehicles/[id]/page.tsx` |
| Users | `features/users/{queries,actions,schema}.ts` + tests; `features/users/components/*`; `app/app/users/page.tsx` |
| Nav | `components/nav/nav-config.ts`, `app/app/trips/page.tsx`, `tests/e2e/dashboard.spec.ts` (nav assertion) |
| Config | `package.json`, `package-lock.json`, `next.config.ts` |
| Strings | `lib/strings.ts` (`import`, `users`, nav) |
| E2E | `tests/e2e/{import,users}.spec.ts`; `tests/e2e/{alerts,maintenance}.spec.ts` (waits); `tests/e2e/reports.spec.ts` (label assertion) |
| Guard | `tests/unit/no-service-role.test.ts` (NFR-1 grep) |
| Docs | `README.md`, `docs/DEMO.md` |

## Risks

- **plpgsql size.** `fn_import` is the largest function in the project. Mitigations:
  - per-sheet validation is split into helper functions (`fn_import_check_vehicles` and the like), each `security invoker` and revoked from `authenticated`, so only `fn_import` calls them;
  - pgTAP covers each rule.
- **Dry-run fidelity.** A subtransaction rollback undoes the writes, but sequences advance and `now()` stays fixed. Neither matters here (UUID keys).
- **Live writes.** Applying 0022 and 0023, and each e2e import-and-undo run, write to the live project. The usual protocol applies: go-ahead, snapshot before and after. The e2e removes its own rows through `fn_undo_import`.
- **Alert titles keep keys.** `recalc_service_status` writes "engine_oil overdue" as alert text. Changing that means editing a 0004 function in a new migration, so it is noted for a later change and kept out of 010.
- **SheetJS API drift between 0.18 and 0.20.** Small, and caught by the 009 writer tests and `reports.spec.ts`.
- **Sample drift.** The committed `.xlsx` is checked against its JSON fixture on every Vitest run (D9).

## Grounding sources

- `CLAUDE.md`:
  - "Critical business rules live in Postgres functions/triggers … UI never duplicates them." (D3)
  - "One Zod schema per form in `schema.ts`, used by the form AND the server action." (D1, D2)
  - "Never expose the service role key to the client. Use it only in server code." (D6: no invite; NFR-1 grep)
  - "Ask before adding a new dependency or changing the data model." (the data model was approved; D9 adds no dependency)
  - "All text in English, kept in one place so translation can be added later." (strings)
- `docs/ARCHITECTURE.md`:
  - §4 "Data Import | One-time Excel import | Manager" (D2 caller check);
  - §6.2 matrix row "Users: Owner manage | FM manage (not Owner)", as quoted in 0007's comment (D6);
  - §11 "Preview | Vercel preview per pull request | Supabase staging project (EU)" (D12).
- `docs/BRD.md`:
  - §14 "All 50+ vehicles and the existing Excel history are loaded." (why the import exists; real data waits for production, per Decision 1);
  - §13 journeys (DEMO.md).
- `README.md`: existing commands and setup, extended by D12.
