# Learnings: 002-vehicles-documents-detail

Build learnings, spec gaps, and patterns discovered.

**Categories:** spec_gap | design_gap | pattern | best_practice | agent_issue

---

## [L1] design_gap — design.md asserted that v_vehicle_summary already compute...

**When:** 2026-12-05 05:12 UTC
**Category:** design_gap
**Priority:** high
**Status:** pending

### Detail
design.md asserted that v_vehicle_summary already computes worst_alert_level, without checking its type. It computes max(fn_alert_level_rank(level)) -- an integer -- and the rank is lossy: overdue and expired both map to 3, so the level cannot be recovered in TypeScript. An unplanned migration 0011 was needed mid-build to split worst_alert_rank from worst_alert_level.

### Action
When a design cites an existing view or function as already providing something, quote its definition in design.md rather than its name

---

## [L2] design_gap — T1 was planned as 'drop the delete policy'. There was no ...

**When:** 2026-12-05 05:12 UTC
**Category:** design_gap
**Priority:** medium
**Status:** pending

### Detail
T1 was planned as 'drop the delete policy'. There was no delete policy: the fleet manager's delete arrived through a 'for all' policy, so the migration had to split it into three verb-specific policies and the test had to prove the other three verbs survived.

### Action
Before planning a policy change, read the policies rather than the permission matrix

---

## [L3] design_gap — Six files were modified without being declared in any tas...

**When:** 2026-12-05 05:12 UTC
**Category:** design_gap
**Priority:** medium
**Status:** pending

### Detail
Six files were modified without being declared in any task: migration 0011, scripts/gen-types.mjs, features/shared/section-result.ts, document-dialog.tsx, lib/utils.ts (formatDate), playwright.config.ts, and two shadcn components (button, label) pulled in as dependencies of the twelve requested.

### Action
Expect a declared file list to be a floor, not a ceiling; record deviations as they happen rather than at the end

---

## [L4] best_practice — npm run gen:types:remote was broken and failed destructiv...

**When:** 2026-12-05 05:13 UTC
**Category:** best_practice
**Priority:** high
**Status:** pending

### Detail
npm run gen:types:remote was broken and failed destructively. On Windows npm runs scripts through cmd.exe, where the shell variable in the script is literal text; the CLI printed a JSON error and the redirect had already truncated lib/database.types.ts, replacing 1402 lines of types with that error.

### Action
Never redirect a command's stdout straight over a file it regenerates; write only after validating the output

---

## [L5] pattern — Installed libraries were a major version ahead of what th...

**When:** 2026-12-05 05:13 UTC
**Category:** pattern
**Priority:** medium
**Status:** pending

### Detail
Installed libraries were a major version ahead of what the plan assumed: TanStack Table is v9 (useTable/tableFeatures, not useReactTable), and the shadcn registry resolves the class merger to an npm package named cn rather than the project's lib/utils.

### Action
Check installed major versions against the API being written before writing it, not after the typecheck fails

---

## [L6] best_practice — Three schema defects were caught only because the unit te...

**When:** 2026-12-05 05:13 UTC
**Category:** best_practice
**Priority:** high
**Status:** pending

### Detail
Three schema defects were caught only because the unit tests covered coercion: z.coerce.number() turns a blank odometer box into 0, z.coerce.boolean() turns the string 'false' into true (so every deactivation would have reactivated), and Zod 4's z.uuid() rejects the version-0 UUIDs Postgres accepts.

### Action
Test the coercion path of every Zod schema that reads FormData, not only the happy path

---

## [L7] pattern — RLS denies SELECT by filtering rows, not by raising, so a...

**When:** 2026-12-05 05:13 UTC
**Category:** pattern
**Priority:** low
**Status:** pending

### Detail
RLS denies SELECT by filtering rows, not by raising, so a section cannot learn 'denied' from an error. Denial must be decided from the caller's role against the matrix; deriving it from the query would render every denied section as an empty list.

### Action
loadSection takes the allowed roles as an argument for this reason -- keep it that way

---

## [L8] design_gap — FR-14 asks the movement history to show who made each mov...

**When:** 2026-12-14 17:27 UTC
**Category:** design_gap
**Priority:** medium
**Status:** pending

### Detail
FR-14 asks the movement history to show who made each movement, but profiles RLS lets an editor read only their own profile row, so names cannot be resolved without a new view

### Action
Decide in 004 or a follow-up whether to add a security-definer v_user_names view; until then the ledger shows date only

---

## [L9] best_practice — A pgTAP dry run of a migration is possible without a loca...

**When:** 2026-12-14 17:27 UTC
**Category:** best_practice
**Priority:** high
**Status:** pending

### Detail
A pgTAP dry run of a migration is possible without a local database: insert the migration after begin; in a copy of each suite and run them through db:test, which rolls back

### Action
Use this for every behaviour-changing migration before applying it live

---
