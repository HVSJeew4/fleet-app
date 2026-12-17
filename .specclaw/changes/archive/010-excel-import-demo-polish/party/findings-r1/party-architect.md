### [BLOCK] party-architect — Matching and dedupe implemented twice: once in the Check step, again in the import function
**Quotes:** > 2. **Check.** Every row is validated with one Zod schema per sheet (CLAUDE.md rule 4), and cross-checked against the database and the rest of the file:
**Quotes:** > The result is a **preview**: counts per sheet (new, already present and skipped, errors)
**Quotes:** > The import's own rules (matching, dedupe and counts) also live in that function, not in the UI.
**Problem:** The proposal describes two places that decide whether a row is new, already present or a duplicate. The Check step does it in the server action: it cross-checks registrations and part numbers against the database, finds in-file duplicates and produces the "new / already present and skipped" counts. The import function then does matching, dedupe and counts again. That makes two writers of the same fact. The first time the two disagree (case or whitespace in a registration, the maintenance "identical" key from open question 3, a row another user added between check and import), the preview promises one set of counts and the import writes a different one. Rule 3, which the proposal itself cites, says business rules are not duplicated outside Postgres. The handoff between the two steps is also not specified. The file is "not stored", so the Import step must either re-upload and re-parse it, or take back the checked rows from the client. The proposal does not say which, and it does not give the payload shape the function accepts.
**Fix:** Make the preview a dry run of the same Postgres function, for example a `p_dry_run` flag that computes the counts and errors and then rolls back. Then one path produces both the preview and the import. Keep only per-cell Zod shape validation in the action. State in the artifact how the rows reach the Import step and the JSON shape the function takes.
**Status:** upheld

### [WARN] party-architect — Documents have no match key, so "re-running is safe" does not hold for them
**Quotes:** > documents become the current document per type (0010).
**Quotes:** > **Re-running is safe.** Existing vehicles (by registration) and parts (by part number) are matched and **never overwritten**. A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
**Problem:** Match rules are given for vehicles, parts and maintenance, but not for documents. A second upload of the same file would insert each document row again. Because an imported document "becomes the current document per type", it would also replace whatever is current for an existing vehicle. That contradicts both "imports nothing" and "Updating ... existing records through the import" being out of scope. Two implementers would choose different keys: type alone, type and reference, or type and expiry date.
**Fix:** State the document dedupe key, for example vehicle, type, reference and expiry date. State what happens when an existing vehicle already has a current document of that type: skip the row, flag it as an error, or supersede the current one.
**Status:** upheld

### [WARN] party-architect — Replaying history through fn_save_maintenance gives order-dependent schedule state, and no order is specified
**Quotes:** > maintenance rows go through `fn_save_maintenance` with no part lines, so service schedules reset and alerts recompute;
**Problem:** Each call is described as resetting the service schedule. When years of history are replayed in one transaction, the schedule ends up reflecting whichever row was processed last, not the most recent service. A sheet sorted by vehicle, by garage or not sorted at all gives different "next due" values for the same data. The contract does not say what order the function processes rows in. It also does not say how this interacts with the odometer guard raised in open question 4, which is likewise order-sensitive.
**Fix:** Specify that maintenance rows are applied in ascending (vehicle, date, odometer) order, or that schedules and alerts are recomputed once per vehicle after all rows are inserted.
**Status:** upheld

### [WARN] party-architect — service_type becomes both a human label and a join key, and the co-changes are not all named
**Quotes:** > Fix it in `seed.sql`, and on the live project with a reviewed, one-off `update` of the demo rows. Only `DEMO-` vehicles' rules and records are changed; no rows are deleted.
**Quotes:** > Service rules and maintenance records must change together, because the schedule matches on `service_type`.
**Quotes:** > Modified: `package.json` and lock (xlsx source), `nav-config.ts`, `lib/strings.ts`, `seed.sql`, three older e2e specs.
**Problem:** The proposal says the schedule joins rules to records on `service_type` by string equality. It then changes the stored value from a key to display prose, and the import will now write that column from the client's typed text. "Brake Inspection" and "Brake inspection" will silently fail to match a rule, and the schedule will not reset. The template says it lists "allowed values for every list column", but it does not say whether service type is one of those lists. Blast radius: any pgTAP test, 009 report e2e or fixture that asserts the old key values has to change in the same commit. The Modified list names `seed.sql` and three older e2e specs only, and those specs are named for timing fixes, not for this.
**Fix:** Either keep keys in the data and render labels through `lib/strings.ts`, or keep the readable values but make service type a closed list in the template that the import function validates against existing service rules. Add the affected tests to the Modified list.
**Status:** upheld

### [WARN] party-architect — Users role-change and deactivate: the enforcing layer and the co-changes are unspecified
**Quotes:** > `0023` users functions, if role changes need one;
**Quotes:** > deactivate or reactivate;
**Quotes:** > and a user cannot demote or deactivate themselves.
**Problem:** The proposal does not say which layer owns these rules. The self-demotion and self-deactivation guards could sit in the server action or in Postgres. Rule 3 points to Postgres, but the migration is only "if role changes need one". Deactivation is a half-landed change unless the auth or RLS path reads the flag. The proposal does not name what must change at the same time for a deactivated user to actually lose access: role-check helper, RLS policies, Supabase Auth ban, or middleware routing. It also does not say whether the active flag already exists or is a schema change, which matters because Scope says the data model gains "at most one small audit table".
**Fix:** Name the layer that enforces the self-guard. Name the mechanism that makes "deactivated" deny access, and the existing helpers or policies it touches. State whether the active flag already exists or is part of a migration.
**Status:** upheld

### [WARN] party-architect — Import and invite tests lack a deterministic seam against the shared live project
**Quotes:** > upload the clean sample, import it, and see the vehicles, history and stock;
**Quotes:** > Any test that writes cleans up after itself, so runs can repeat on the shared live project.
**Quotes:** > The usual protocol applies: snapshot before and after, the developer's go-ahead for each live write, and no deletes.
**Quotes:** > The invite path is tested in pgTAP and unit tests, not by sending real email.
**Problem:** On a second run, the import e2e only sees "new vehicles, history and stock" if the first run's `SAMPLE-` vehicles, documents, maintenance, ledger entries and recomputed alerts were removed. That cleanup is a cascading delete, which conflicts with the stated "no deletes" protocol, and the proposal does not specify it. Without it the suite passes once and then fails. Separately, the invite runs the Supabase Auth admin call from server code. pgTAP cannot reach it, and a unit test needs an injectable admin-client stub that the design does not mention.
**Fix:** Put the import function's semantics in pgTAP inside a rolled-back transaction. Make the e2e assert outcomes that do not depend on state (for example a per-run unique prefix, or "after import, the sample is present; a re-import adds zero"), or specify the scoped cleanup and get it approved as an exception to "no deletes". Name the stub seam for the Auth admin client.
**Status:** upheld
