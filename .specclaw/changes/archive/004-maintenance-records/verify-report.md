# Verification Report: 004-maintenance-records

**Verified:** 2026-12-15
**Model:** Sonnet 5.5 (independent verifier); orchestrator corrections marked below
**Verdict:** PASS

Method: spec, design and implementation read; evidence files read. Lint,
typecheck and vitest were re-run by the verifier. The slow tiers came from
captured runs: the live pgTAP suite and the full Playwright suite with
`--workers=1`.

## Acceptance Criteria

- ✅ **AC-1:** P × 3 leaves P at 7, with one out/maintenance movement whose source_id is the record. Live pgTAP, `100_maintenance_save.sql`:
  - "AC-1: P is 10 less 3 = 7"
  - "the record caused exactly one movement"
  - "and it is out/maintenance 3 of P"
- ✅ **AC-2:** Re-saving with P × 5 leaves P at 5 and writes exactly two new movements. pgTAP:
  - "P is 7 + 3 back - 5 = 5"
  - "exactly two new movements (3 in total)"
  - "one in/reversal of the old 3"
  - "one out/maintenance of the new 5"
- ✅ **AC-3:** Swapping to Q × 2 leaves P at 10 and Q at 8. pgTAP: "P is back to 10" and "Q is 10 less 2 = 8".
- ✅ **AC-4:** Unchanged re-saves write 0 movements, and removing the line returns Q to 10. pgTAP:
  - "two unchanged re-saves add no movement (still 5)"
  - "FR-11: a unit-cost-only change adds no movement"
  - "removing the line returns Q to 10"
- ✅ **AC-5:** Deleting a record returns R to 10, and its history stays. pgTAP:
  - "R is back to 10"
  - "the out 4 is still there, with the in/reversal 4 (2 movements)"
  - "one in/reversal of 4"
- ✅ **AC-6:** Deleting a record linked to an issue is refused, and the record and the issue are unchanged. pgTAP:
  - "a record linked to an issue cannot be deleted"
  - "the record is still there"
  - "and the issue is unchanged"
  - "the refused delete gave nothing back"
- ✅ **AC-7:** pgTAP shows these refusals, and that the refused calls moved no stock:
  - a driver: 42501;
  - the Owner: 42501;
  - `total_cost`: 22023;
  - audit columns: 22023;
  - a foreign line id: 22023.
- ✅ **AC-8:** An Editor removes a line through the function, and a raw DELETE changes 0 rows. pgTAP: "a raw delete of the line by the editor changes 0 rows" and "removing it through the function returns Q to 10".
- ✅ **AC-9:** `v_user_names` shows an Editor the Fleet Manager's name and shows a driver no names. An inactive user also sees no names (extra case).
- ✅ **AC-10:** No part disagrees with its ledger after the suite runs. The full live suite gives "passed 170 failed 0".
- ✅ **AC-11:** The live reconciliation before and after 0015 is identical: 27 rows, every diff 0.
  - *Orchestrator:* the verifier read the after file only. I confirmed it with a scripted diff of the two files: `diff` reports no difference across all 27 rows.
- ✅ **AC-12:** `features/maintenance/schema.test.ts` covers:
  - a blank odometer, labour cost or parts cost is an error, not 0;
  - a service needs a service type;
  - downtime may not end before it starts;
  - lines JSON is parsed, and a quantity of 0 is rejected.

  vitest: 215 of 215 pass.
- ✅ **AC-13:** `features/maintenance/actions.test.ts`:
  - `describe.each(['driver','owner'])` checks that create, update and delete touch only `profiles`;
  - "delete is Fleet Manager only" checks that an Editor is refused before any write.
- ✅ **AC-14:** `tests/e2e/maintenance.spec.ts:73` "log a repair using 2, edit to 1, delete; stock follows each step" passes.
- ✅ **AC-15:** `maintenance.spec.ts:129` passes: the filter shows only services, and the count matches the rows.
- ✅ **AC-16:** `maintenance.spec.ts:144` passes: the Owner sees no create, edit or delete controls, and `/new` redirects the Owner away.
- ✅ **AC-17:** `maintenance.spec.ts:104-106` asserts the movement author shows "by <name>" and is not "Unknown". The check runs inside the AC-14 journey. `movement-list.tsx` renders `strings.common.by(...)`.
- ✅ **AC-18:** All checks pass:
  - lint and typecheck are clean;
  - vitest passes 215 of 215;
  - `db:test` passes 170 of 170;
  - e2e passes 46 with 8 skipped (mobile-project skips by design), exit 0;
  - `next build` succeeds.

## Design and rules checks

D1, D2, D3 and D5 are met (D4 is "no schema change", also met). Also met:
- EC-4 and EC-6;
- FR-3, FR-6 and FR-11;
- NFR-1, NFR-2, NFR-3 and NFR-5 (no dependency change);
- the CLAUDE.md rules:
  - server actions with Zod on the server;
  - deny by default;
  - no `any`;
  - no service-role key;
  - types regenerated.

## Test Results

- vitest: 15 files, 215 tests, all pass.
- Live pgTAP: 170 passed, 0 failed.
- Playwright (`--workers=1`): 54 tests, 46 passed, 8 skipped, exit 0.
- **First-run flake, `parts.spec.ts:101`** (003's "a matching count records nothing"):
  - **What happened:** the first full run failed at the 5 s expectation. The dialog inputs were correct and the submit button was on "Loading…".
  - **Scope:** the file was not changed by 004.
  - **Later runs:** two later full runs passed.
  - **Classification:** a timing flake from a slow server action under the dev server. It is not a 004 defect.

## Issues Found

No blocking issues. Observations:

1. **Flaky 5 s expectation in `parts.spec.ts:101`.** Follow-up chore: give the stocktake result a longer timeout or wait on the action's completion.
2. **Reversal rows have `maintenance_record_id` null by design** (D1, which avoids an FK failure during the cascade). FR-10 states only `source_id`. A one-line clarification in the spec would help readers.
3. **AC-17 is asserted inside the AC-14 journey test.** That is acceptable.
4. *(Orchestrator correction)* The verifier reported a duplicated criteria block in spec.md. The file has one `## Acceptance Criteria` section. The duplication was in the generated verifier context, not the spec.

## Summary

**Passed:** 18/18 criteria
**Failed:** 0/18 criteria
**Verdict:** PASS
