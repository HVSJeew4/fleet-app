### [BLOCK] party-ba — The "data in the project right now" counts are asserted with no source, and the proposal later calls the same data seed data
**Quotes:**
> There are 50 vehicles, 150
> documents, 377 maintenance records and roughly 1,450 trips in the project right
> now, and the only way to read any of it is a SQL client.
> A vehicle has ~29 trips in
> the seed
**Problem:** The proposal says this data is in the project now, and open question 3 calls it "the seed". Those are different claims. The proposal never says whether a database was provisioned and loaded. Project CLAUDE.md states that no Supabase project exists and that migrations and RLS tests have never been run. The proposal also says "tested RLS policies" and "change 001 proved it does so correctly", and cites no run or report for either. The whole premise, "a database that nobody can see", and the claim that reads "need no new schema and no new policies" depend on a live, verified database. The text on the page does not establish one.
**Fix:** State where the counts came from (a query, a seed file, or a count asserted in the seed) and whether any database is running. If none is, restate the problem as "no UI exists over the schema and seed". Drop "tested" and "proved" unless a verification report is cited.
**Status:** upheld

### [BLOCK] party-ba — The proposal's own numbers contradict its scale argument for the trip list
**Quotes:**
> There are 50 vehicles, 150
> documents, 377 maintenance records and roughly 1,450 trips
> Every one of those tables already exists, is already seeded with a year of
> history
> A vehicle has ~29 trips in
> the seed but would accumulate hundreds a year.
**Problem:** The seed is said to hold "a year of history" and about 29 trips per vehicle (1,450 / 50). The same paragraph says a vehicle would accumulate "hundreds a year". Both cannot be true. Either the seed is not realistic, or the "hundreds" figure is unsourced. Open question 3 (window size) and the "see all" scope depend on this number. The figure also feeds the decision to read every history table now.
**Fix:** Reconcile the two figures, and cite the source of the real expected trips per vehicle per year.
**Status:** upheld

### [WARN] party-ba — The question the client wants answered is cross-fleet, but the deliverable answers it one truck at a time
**Quotes:**
> BRD section 13 names the question the client actually wants answered — *"which
> trucks cost us the most, and why?"*
> a dense TanStack Table over all 50 vehicles: registration,
> make and model, type, status, odometer, and a worst-of alert indicator.
**Problem:** "Which trucks cost the most" needs a comparison across vehicles. The list has no cost column and cannot be sorted by cost. Cost appears only as per-vehicle "cost totals" on the detail page. Someone would have to open 50 pages to answer the question. The stated pain is therefore not addressed by what ships, and dashboards are deferred to 006. The proposal uses this question as justification without saying that this change only enables it indirectly.
**Fix:** Either add a cost-per-vehicle column to the list, or say plainly that this question is not answered until 006 and stop citing it as the reason for this change.
**Status:** upheld

### [WARN] party-ba — The justification for building all read sections now rests on a claim its own text undercuts
**Quotes:**
> Deferring the read means the detail page ships
> three times (once empty, once half full, once complete) instead of once, and
> the client sees a page of empty boxes at the first demo.
> Every one of those tables already exists, is already seeded with a year of
> history
**Problem:** If the tables are seeded, a deferred section would show seeded data and not be "empty". Empty boxes appear only if the sections are not built at all. That is a scaffold, not the deferral the proposal is arguing against. The "ships three times" claim is also unsupported: no one has said sections must ship separately. The stated harm is partly a strawman, and it is the premise of the "one real design decision".
**Fix:** Name the real cost of deferral (rework, or a demo gap) and evidence that the client demo requires full history.
**Status:** upheld

### [WARN] party-ba — No acceptance criteria exist, and the one verification described does not test the main claim
**Quotes:**
> make the detail page genuinely
> complete rather than a scaffold with "coming soon" panels.
> A Playwright journey: sign in as Fleet Manager → create a vehicle → add a
> document → see both on the detail page
**Problem:** "Genuinely complete" is the central goal, but no criterion defines it, so it cannot fail. The only journey covers newly created records, which have no history. It never shows that maintenance, trips, refuels, parts, costs or alerts render for a seeded vehicle. FR-VEH-05's "full history" would pass while all of those sections are broken or empty. Nothing falsifies "list, filter, sort, search all 50" either.
**Fix:** Add criteria, each observable: for a named seeded vehicle, each history section shows N rows and the cost total equals a stated value. Add that filter and search return the expected set.
**Status:** upheld

### [WARN] party-ba — "Full history" in the requirement conflicts with the windowed detail page the proposal assumes
**Quotes:**
> Each vehicle has a detail page showing its full history:
> The proposal assumes the
> detail page shows a recent window with a "see all" link, rather than every
> trip ever.
**Problem:** "Full history" carries two readings, everything or a recent window. They produce different builds, and the proposal defers the choice to an open question. The "see all" link has no destination in scope, because no trip-list route is listed. The same ambiguity applies to the other history tables, and the proposal addresses only trips.
**Fix:** Define "full history" per section. If a window is used, say where "see all" goes, or drop the link from scope.
**Status:** upheld

### [NOTE] party-ba — "Remove" documents versus "no deletion" leaves the term undefined
**Quotes:**
> BRD section 6 rules out deletion. The UI offers
> activate and deactivate only.
> add, edit and remove documents against a vehicle
**Problem:** Rule 3 says the UI offers no deletion. Item 4 offers "remove" for documents. "Remove" could mean hard delete or deactivate/archive, and the build differs. Open question 2 ("history of superseded documents") depends on which it is.
**Fix:** Define "remove" for documents, and state whether BRD section 6 applies to them.
**Status:** upheld
