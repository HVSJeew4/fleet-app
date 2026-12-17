### [WARN] party-ba — The import is built for a client sheet nobody has seen, and the proposal contradicts itself on what changes if the sheet differs
**Quotes:**
> The client's own sheet (not yet shared, BRD §10) is copied into the template once. If the client's columns turn out to differ, only the template changes, not the import pipeline.
> Validated with one Zod schema per sheet (CLAUDE.md rule 4)
**Problem:** The stated problem is that the client's history lives in the client's Excel sheet. The proposal admits it has not seen that sheet. It then claims a column mismatch would only change the template. Its own design says otherwise. There is one Zod schema per sheet, a check step keyed to named columns, and a Postgres function that takes the checked rows. A different column set changes all three. The one claim that supports the "template, not pipeline" scope is therefore false as written. The proposal also never says who copies the data into the template, or whether the data has the shape the five sheets assume. The shape is assumed, for example one current document per type, or maintenance costs split into labour and parts.
**Fix:** State that the template and sheet schemas are provisional until the client's sheet is seen. Or make the import's success depend on a real sample from the client. Drop the claim that only the template changes.
**Status:** upheld

### [WARN] party-ba — Volume figures and "years of repairs" are asserted with no source
**Quotes:**
> That means about 50 vehicles, around 150 documents and years of repairs, each entered by hand.
> Limits: `.xlsx` only, at most 5 MB, at most 5,000 rows per sheet.
**Problem:** The 150 documents and "years of repairs" figures appear nowhere in the BRD citations, and the proposal gives no source for them. They justify building a bulk import instead of manual entry. They also set the 5,000-row and 5 MB caps. The proposal does not say whether the caps are chosen from real data or invented.
**Fix:** Cite where the counts come from, such as the BRD or the client. Otherwise mark them as guesses and don't derive limits from them.
**Status:** upheld

### [WARN] party-ba — The proposal states no acceptance criteria, and its main goal has no check
**Quotes:**
> "Import existing Excel data so the system is useful from day one"
> "All 50+ vehicles and the existing Excel history are loaded."
> Small fixes found while doing the above, each listed in `tasks.md`. Nothing speculative.
**Problem:** The proposal cites BRD §12 and §14 as the reason for the work. No criterion checks that the client's real history is loaded or that the Fleet Manager finds it useful. The e2e plan only proves the pipeline works on the invented `SAMPLE-` file. A green suite can ship while the client's actual sheet fails to import. "Nothing speculative" cannot fail. "The full suite is green" says nothing about the import.
**Fix:** Add a criterion tied to the BRD §14 outcome. Example: a copy of the client's real sheet, after mapping into the template, imports with zero errors on staging. Give each polish item a testable done condition.
**Status:** upheld

### [WARN] party-ba — "Polish" and "demo needs finishing" bundle unrelated pains, and the Users and Trips work has no stated problem
**Quotes:**
> The nav still shows three "soon" items: Trips and fuel, Users and Import.
> **Users** (`/app/users`), Owner and Fleet Manager:
> **Trips and fuel** (`/app/trips`): a fleet-wide trip list and refuel list, filtered by range, vehicle and driver.
**Problem:** The only pain offered for Trips and Users is that the nav says "soon". That is a symptom. No user is named who is blocked because these pages are missing. The proposal never says which BRD §13 demo journey needs a trips list or user management. The real pain might be an unfinished-looking demo, but then the fix is hiding the nav items or labelling them. Building two modules answers a different problem. The Users page also adds invite-by-email, which open question 1 admits may be out of scope.
**Fix:** For each module, name the journey or user that fails without it. Otherwise remove it from the problem statement and handle it as nav cleanup.
**Status:** upheld

### [WARN] party-ba — "Identical" maintenance row and "already present and skipped" are load-bearing terms with competing readings
**Quotes:**
> A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
> counts per sheet (new, already present and skipped, errors)
> "Identical" means same vehicle, date, type, odometer and work done.
**Problem:** "Identical" is defined only in an open question. The main text uses it for the claim "re-running is safe" without that definition. The definition omits cost, garage and downtime. A re-upload with a corrected cost would be skipped silently and the correction lost. This contradicts "imports nothing and says so". "Skipped" is also used both for harmless duplicates and for cases where data differs. Documents and parts matching rules are never stated. A document is "current" per type, but there is no rule for a file row against an existing document of the same type with different dates.
**Fix:** Define the match key and the behaviour for each sheet in the proposal. Say whether a matched row with different field values is reported as a warning or as skipped.
**Status:** upheld

### [NOTE] party-ba — "Live" and "staging" name the same Supabase project, so the staging-demo premise is unclear
**Quotes:**
> There is no staging deployment for the client demo that ARCHITECTURE §11 plans
> The Supabase project `hrcymuxucnikrrfcmqgj` (eu-west-1) already serves that role.
> the import is *meant* to write to the live project, and the demo-data fix updates live rows.
**Problem:** The Problem section says there is no staging. The solution says the existing project already is staging. The Risk section calls the same project "live". It is also where the e2e suite writes. The proposal assumes the client demo environment and the e2e target can be the same database. It does not say what state the client should see. A client-facing run could start from tests that wrote data, or from `SAMPLE-` rows left behind.
**Fix:** Pick one term. State whether the client demo database is separate from the e2e target, and what its starting state is.
**Status:** upheld
