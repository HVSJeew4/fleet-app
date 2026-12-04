### [BLOCK] party-security — The expiry and alert indicators fail open to green when the alert engine has not run
**Quotes:**
> registration, make and model, type, status, odometer, and a worst-of alert indicator.
> green / amber / red expiry state the alert engine already computes.
> - The alerts inbox and pg_cron scheduling — change 005

**Problem:** The list's worst-of indicator and the document expiry colour are both reads of state another process writes, and the process that keeps that state fresh (pg_cron scheduling) is explicitly deferred to change 005. An empty or stale `alerts` table therefore renders exactly as a healthy fleet: green, no banner, no "last computed at". A truck with expired insurance and a truck with no alert row computed are visually identical, and green is the permissive reading. This is the failure mode that looks identical to success, on the one indicator in the change whose whole purpose is to warn. Round 2: party-architect's finding on the worst-of indicator ("the artifact introduces it in a table component without saying the engine or the view supplies it") independently establishes that no seat can point to a source that is guaranteed populated — which is the precondition for this fail-open, not a refutation of it. The two findings are complementary: theirs owns where the ordering is defined, mine owns what the column renders when the ordered input is absent.
**Fix:** Derive the expiry colour for documents on read from `expiry_date` and the `settings` thresholds rather than from the presence of an alert row, so absence of data cannot read as "ok". For the worst-of column, render an explicit unknown state (grey, not green) when no alert computation timestamp is available, and surface the computation's age on the detail page so a stale engine is visible without opening the database.
**Status:** upheld

### [BLOCK] party-security — Documents are hard-deleted with no stated recovery path, in a module whose stated rule is that nothing is deleted
**Quotes:**
> 3. **Deactivate, not delete** — BRD section 6 rules out deletion. The UI offers
>    activate and deactivate only.
> 4. **Documents** — add, edit and remove documents against a vehicle, each with
>    type, provider, reference number, issue date and expiry date, shown with the

**Problem:** The proposal reasons carefully about vehicle destruction and then grants unconditional `remove` on documents one line later without applying the same reasoning. A vehicle document record (insurance, road tax, inspection) is the compliance evidence that the vehicle was legal on a date; removing the row destroys that history with no soft-delete, no audit trail and no undo, and the proposal names no recovery path. The destructive action is also the one reachable by a mis-click in a dialog. Note that no Supabase project is provisioned yet, so there is no backup to restore from either. Round 2: party-ba's NOTE that "remove" is undefined and party-visionary's finding that edit-in-place and removal both destroy renewal history both strengthen rather than weaken this — an undefined destructive verb with no stated recovery path defaults, at implementation time, to the irreversible reading.
**Fix:** Make document removal a soft delete (`deleted_at`/`deleted_by`, filtered out of the default view) so an operator can restore it, or state explicitly in the proposal why a document is safe to destroy and what the operator does to recover one removed in error. If hard delete stays, require a typed confirmation and record the removal in an audit row.
**Status:** upheld

### [BLOCK] party-security — "The UI offers deactivate only" is not a control; the delete grant stays reachable and the deletion is irreversible
**Quotes:**
> 1. **Delete or deactivate?** BRD section 6 says no deletion, but the permission
>    matrix in ARCHITECTURE 6.2 grants the Fleet Manager `delete` on vehicles, and
>    change 001 implemented and tested that policy. The proposal assumes the UI
>    offers deactivate only and the delete policy stays unused.

**Problem:** The proposal's safety argument for vehicle data is that the UI does not offer the button. With Supabase, the browser session holds a key that reaches PostgREST directly; a policy that grants `delete` is exercisable by anyone holding a Fleet Manager session regardless of what the console renders. Declining to build the button is a UX decision, not an authorization boundary. The effect is irreversible and likely cascading (documents, maintenance records, trips attached to the vehicle), and no recovery path is stated for a vehicle deleted this way. The proposal leaves this as an open question, which means the default outcome of shipping is the over-broad grant surviving into production unexercised and untested. Round 2: party-visionary reaches the same line from the precedent side and names a concrete second caller — the change-007 Excel import performing a "replace fleet" delete-and-reinsert that "will pass every policy". That is an independent confirmation that the grant has reachable callers beyond the console, which is exactly the claim this finding rests on.
**Fix:** Resolve this open question before planning rather than after, in the direction of the narrowest grant that still works: drop or restrict the `delete` policy on vehicles (and their child tables) in a migration, leaving deactivate as the only reachable state change. If a hard delete is genuinely wanted, scope the policy to `owner` and state the recovery path (backup/restore or soft-delete tombstone) in the spec.
**Status:** upheld

### [BLOCK] party-security — The entire read surface rests on RLS the proposal asserts is proven, against a project record that says it has never been executed
**Quotes:**
> history, and is already governed by tested RLS policies. Reading them needs no
> new schema and no new policies.
> 001 proved it does so correctly. The UI must therefore **not** offer status as a

**Problem:** This change is the first thing to read `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`, `alerts` and `v_vehicle_summary` from a browser session, and it adds no authorization layer of its own — RLS is the sole gate on all seven. The proposal states that gate is tested and proven, while the project's own standing instruction is that no Supabase project exists, the policies "have never been executed", and the correct description is "written and unverified". A row-visibility policy that is written-but-unexecuted fails open in the specific way that matters here: a view (`v_vehicle_summary`) created without `security_invoker` executes as its owner and returns every vehicle's cost history to any authenticated session, including a driver. There is no second check anywhere in this design to catch that, and the symptom (data renders fine) is indistinguishable from correct behaviour. Round 2: party-ba's BLOCK reaches the same two sentences from the evidence side and confirms independently that neither "tested" nor "proved" is anchored to any cited run. Two seats reading different lenses landing on the same unsupported predicate is the strongest signal on this panel.
**Fix:** Make execution of the change-001 RLS suite against a provisioned project (AC-D1…AC-D6) a hard precondition of this change, as change 001's spec already intends, and add a Playwright or pgTAP case that signs in as `driver` and as `editor` and asserts the detail page's history sections return nothing for a vehicle they are not entitled to. Explicitly confirm `v_vehicle_summary` is `security_invoker` before reading it from a user session. Until then, the proposal should describe these policies as written and unverified rather than tested and proven.
**Status:** upheld

### [WARN] party-security — Server actions are specified with validation but no authorization step
**Quotes:**
> 2. **Vehicle create and edit** — one `schema.ts` Zod schema used by both the
>    React Hook Form client form and the server action, per CLAUDE.md rule 4.
> - `app/app/vehicles/new/page.tsx` — create
> - `app/app/vehicles/[id]/edit/page.tsx` — edit

**Problem:** Zod on the server answers "is this payload well-formed", never "may this caller do this". The proposal names the validation step for every write and names no role check for any of them, and a server action is a public POST endpoint whose page-level route guard does not protect it — a `driver` session can invoke the create, edit or deactivate action directly without ever loading the console. The project standard is deny by default, but the only denial described here is an implicit one inherited from policies that are themselves unverified (see previous finding), which makes this the second layer of a single-layer defence. Round 2: no seat contested the entry point, and party-architect's test finding confirms the Playwright journey exercises only the happy path as a Fleet Manager, so nothing in the stated verification surface would detect the missing check.
**Fix:** State in the spec that every vehicle and document server action begins with an explicit role assertion against the permission matrix (ARCHITECTURE 6.2) and returns a denial before touching the database, and that the Playwright journey includes a negative case: a `driver` or read-only session invoking the create and deactivate actions and being refused.
**Status:** upheld

### [WARN] party-security — The detail page's history reads are unbounded, and the bound is left to an unresolved open question
**Quotes:**
> 3. **Does the detail page need the full trip list?** A vehicle has ~29 trips in
>    the seed but would accumulate hundreds a year. The proposal assumes the
>    detail page shows a recent window with a "see all" link, rather than every
>    trip ever. Confirm the window — last 20, or last 90 days?
> assumes yes: fetch all 50, filter and sort in TanStack Table, no server-side

**Problem:** Seven history sections render on one page, and the only one whose row count is discussed is trips — and even that is deferred to an open question, so the default outcome of planning is "no limit specified, so select everything". Unbounded reads on a page that is the hub of the whole console give any authenticated session a cheap way to make the database do arbitrary work by reloading one URL, and the growth is in the data, not the request, so it degrades silently over a year rather than failing visibly on day one. Round 2: party-architect's WARN on the same open question settles a different half of it — which layer applies the bound — and explicitly notes that a component-side slice "produces identical screens today and diverges entirely" at scale. Their layer answer is the mechanism for my fix; neither finding subsumes the other, and party-ba's BLOCK on the contradictory trip counts means the volume figure the bound would be sized against is itself unsourced, which argues for a hard default limit rather than a tuned one.
**Fix:** Specify an explicit `limit` and ordering on every history query in the design, not only trips, with the "see all" link as the escape hatch, so the unbounded case cannot be reached by default. Resolve open question 3 before planning rather than deferring it into implementation.
**Status:** upheld

### [WARN] party-security — A failed history query is indistinguishable from an empty one
**Quotes:**
> 5. **Vehicle detail page** — the hub. Identity and status header, then history:
>    maintenance records, issues and breakdowns, trips, refuels and fuel economy,
>    parts used, cost totals, and open alerts. All read-only in this change; each

**Problem:** Seven independent reads compose one page and the proposal names no behaviour for any of them failing. The natural implementation renders a failed, denied or timed-out query as an empty section, so "this truck has no open issues" and "the issues query errored or was denied by a policy" produce the same screen. That matters most for the sections whose emptiness is a safety claim — open issues, open alerts, breakdowns — and for the cost totals, where one failed sub-query silently understates the answer to the question the client actually asked ("which trucks cost us the most, and why?"). Round 2: party-architect's test finding ("a query that silently returns the wrong vehicle's trips or drops a join passes every check") and party-ba's acceptance-criteria finding ("FR-VEH-05's 'full history' would pass while all of those sections are broken or empty") both confirm that nothing in the proposed verification distinguishes the degraded render from the healthy one. Their fixes add detection in CI; mine adds detection at runtime, where the operator sees it.
**Fix:** Require each history section to distinguish three states — loaded-and-empty, failed, and denied — rendering an explicit error state rather than an empty one, and require cost totals to refuse to display a number when any contributing query failed rather than displaying a smaller one.
**Status:** upheld
