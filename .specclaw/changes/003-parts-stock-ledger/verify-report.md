# Verification Report: 003-parts-stock-ledger

**Verified:** 2026-12-14
**Model:** Sonnet 5.5 (independent verifier), re-verification by the build session
**Verdict:** PASS

## Re-verification (17:55 UTC): AC-20 closed

The verifier returned PARTIAL. It found 19 of 20 criteria met and none failed.
AC-20 was UNVERIFIED for one reason only: the latest e2e run had crashed with a
Windows worker error (0xC0000142, "Target crashed"), not an assertion. The fix
it named was "re-run `npx playwright test --workers=1` … confirm exit 0. If it
passes, AC-20 becomes MET and the verdict becomes PASS."

That re-run was done on the same commit with a clean tree:

```
HEAD 65bcc5e, git status clean
npx playwright test --workers=1 --reporter=line
  5 skipped
  43 passed (9.2m)
exit=0
```

The 5 skips are `parts.spec.ts` on the [driver] (mobile) project, which is
skipped by design via `isMobile`. The verifier confirmed no AC depends on them.
**AC-20 is therefore MET, and the verdict is PASS (20/20).** The verifier's
original report follows unchanged. Its Issues 2 to 5 still stand as follow-ups
and do not block.

---

## Original verifier report (verdict at the time: PARTIAL)

Basis: 19 of 20 acceptance criteria are MET. AC-20 is UNVERIFIED because the most recent e2e run crashed for environmental reasons. No criterion is NOT MET.

### Acceptance Criteria

Evidence pointers: `090` means `supabase/tests/090_stock_ledger.sql`, `050` means `supabase/tests/050_rls_parts_settings.sql`. pgTAP evidence is `verify-extra.txt`: total 128/128 after the re-run.

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | MET (caveat) | 090 `AC-1: 10 plus a stock-in of 5 is 15`. The insert is `in`/`stock_in` and stock is asserted at 15. "Exactly one in/stock_in movement" has no dedicated assertion. It is covered indirectly by the 090 count of 4 movements (opening, in, adjust_out, adjust_in). |
| AC-2 | MET | 090 asserts delta -3, stock 12, and one `adjust_out` of 3 with source `stocktake` and the reason. It asserts delta +8, stock 20 (counted 20 against expected 12, as editor). It asserts delta 0 and an unchanged movement count (4) for a matching count. |
| AC-3 | MET | 090 `AC-3: a stale expected figure is refused` (`throws_ok` P0001, "stock changed since the count was started"). The migration sets `hint = 'stock_changed'` at 0014 line 326, but the assertion matches the message and not the hint. "Writes nothing" is shown by the stock still being 15. There is no movement-count assertion at that point, but a refused function call rolls back its writes. |
| AC-4 | MET | 090 has three `throws_ok` assertions with P0001: editor, fleet manager, and `clear_authentication` (role postgres, i.e. the table owner). The guard is `fn_guard_qty_in_stock`, which refuses unless `app.ledger_write` is on (0014 lines 198-210). The assertions match on errcode only, with a null message. |
| AC-5 | MET | 090 asserts stock is 7 after inserting a part with 7. It asserts exactly one movement with source `opening_balance`, quantity 7, type `adjust_in`. It asserts no other movement exists. |
| AC-6 | MET (numbers differ) | 090 inserts a `maintenance_parts` line of 4 against a part at 7, leaving 3, not "4 against 10, leaving 6". The deduction logic is the same. It asserts an `out`/`maintenance` movement with `source_id` equal to the record. The "exactly one" clause is an `exists` check, not a count. The 050 low-stock assertions are unchanged and passed in the first pgTAP run (67/67). |
| AC-7 | MET | 090 raises `min_stock` to 5 against stock 3 and asserts an open alert at level `due`. A stock-in to exactly 5 then leaves 0 open alerts. Both halves of the AC are asserted. |
| AC-8 | MET | 090 asserts that zero parts disagree with `sum(movement_sign(movement_type) * quantity)`. It runs after the ledger has been mutated. The expected figures in the other assertions are hand-worked, so this is not the only check. |
| AC-9 | MET | 090 has four `throws_ok` with 42501: driver `fn_stocktake`, driver insert, owner `fn_stocktake`, owner insert. |
| AC-10 | MET | 090 `AC-10: a new adjust movement is refused` (23514). |
| AC-11 | MET | The before capture (`reconciliation-before.md`) shows 12 DEMO parts, every one with qty_in_stock different from the ledger sum, and 0 legacy `adjust` rows. The after capture (`reconciliation-after.md`) shows the same 12 qty_in_stock values (12, 12, 22, 65, 22, 29, 52, 45, 14, 4, 9, 2) with every diff at 0.00. The `verify-extra.txt` re-check also shows diff 0.00 on all 24 parts, including 12 E2E-created parts. Evidence is a recorded query output, not a re-run by the verifier. |
| AC-12 | MET | `features/parts/schema.test.ts` has these cases. Blank unit cost is rejected, blank min stock is rejected, blank counted is rejected, and a blank opening stock is "not entered, not 0". Zero, negative and blank stock-in quantity are rejected. A missing stocktake reason is rejected. Negative opening stock is rejected. Vitest re-run: 5 files and 42 tests passed (parts, shared, last-computed). |
| AC-13 | MET (note) | `features/parts/actions.test.ts` runs `describe.each(['driver','owner'])` over `createPart`, `updatePart`, `stockIn`, `stocktake`. It asserts `state.error` is truthy and every touched table is `profiles`. The actions return an error state rather than throwing. This matches the 002 pattern, but the AC wording "throws NotPermitted" is met by refusal, not a literal throw. The file also has a signed-out case and positive controls. |
| AC-14 | MET | `tests/e2e/parts.spec.ts:66`. Create with opening stock 5, stock-in 3, then stock reads 8 and 2 movement rows (one `opening_balance`, one `stock_in`/`in`). Passed in both e2e runs. |
| AC-15 | MET (numbers differ) | `parts.spec.ts:83` is a stocktake from 5 to 3. It checks one `adjust_out` of 2 with source `stocktake` and the reason text, and stock reads 3. The AC says "to 6", but the clause (an `adjust_out` of 2 with the reason) is exercised. `parts.spec.ts:101` covers the matching count. Passed in both runs. |
| AC-16 | MET | `parts.spec.ts:113`. After toggling "low stock only", it asserts DEMO-TYR-315 is shown (stock 2, min 8). Every row's status is not "In stock". The count on the page matches `n / total`, where n is the row count. Passed in both runs. |
| AC-17 | MET | `parts.spec.ts:133`. The owner sees rows and stock on the detail page. `parts-new`, `part-stock-in`, `part-stocktake` and `part-edit` each have count 0. `/app/parts/new` redirects away. Passed in both runs. |
| AC-18 | MET | `features/shared/partial-total.test.ts`: `partialTotal(8, 3)` gives 'Showing the 3 most recent of 8.' and `partialTotal(8, 8)` gives null. The AC says "3 of 8", but the output string contains "3 ... of 8" via `strings.vehicles.detail.showingLatest`. Treated as the same intent. `partialTotal(377, 20)` also contains 377. |
| AC-19 | MET | `features/vehicles/components/last-computed.test.ts`: `lastComputedLabel(null)` gives 'Alerts not computed yet'. |
| AC-20 | UNVERIFIED at the time (MET after re-verification, see top) | Lint, typecheck, vitest, build and pgTAP pass (see Gates). The e2e suite was not shown passing by the latest run at the time. See Issues 1. |

Skipped e2e tests: the 5 skipped tests are `parts.spec.ts` on the [driver] (mobile) project, skipped by design via `isMobile`. They do not affect any AC. AC-14 to AC-17 are all console-role journeys and ran and passed on the [console] project. No AC requires a mobile parts journey.

### Gates

| Gate | Result |
|---|---|
| lint (`eslint .`) | clean, no output |
| typecheck | exit 0 (`verify-extra.txt`) |
| unit (vitest) | 13 files, 181 tests passed (collector run). Verifier's targeted re-run: 5 files, 42 tests passed. |
| build (`next build`) | compiled, TypeScript finished, routes `/app/parts`, `/app/parts/[id]`, `/app/parts/[id]/edit`, `/app/parts/new` present |
| pgTAP (`npm run db:test`) | first run: 67 passed, 0 assertion failures; files 070, 080 and 090 hit "ERROR fetch failed". Re-run of 070/080/090: 61 passed, 0 failed. Total 128/128. 090 contributes 27 planned assertions. |
| e2e, run 1 (HEAD 65bcc5e, tree clean, exit 0) | 43 passed, 5 skipped (parts on [driver]), 0 failed |
| e2e, run 2 (same HEAD, exit 1) | 14 passed, then the environment crashed: worker exit code 3221225794 (0xC0000142), "Target crashed". Every test after #14 failed with "worker process exited unexpectedly". There was no assertion failure. |
| e2e, run 3 (re-verification, 17:55 UTC, HEAD 65bcc5e, `--workers=1`) | **43 passed, 5 skipped, exit 0** |

pgTAP adequacy: the "fetch failed" errors came from the network client (Management API), not from a failed assertion. The re-run covered exactly the three affected files and passed 61/61, so the full set was seen passing across two executions (67 + 61 = 128). This is adequate, with the caveat that no single run saw all 128. Earlier in the build, a single run did pass 128/128 (T4, after 0014 was applied).

### Issues Found

1. **e2e: the latest run crashed, so AC-20 was UNVERIFIED.** Resolved by run 3 above.
2. **FR-14 "who and when" is not met; date only.** The movement history shows the date but not who made the movement. This is recorded in `.specclaw/learnings.md` (design_gap, pending): profiles RLS lets an editor read only their own row, so names cannot be resolved without a new `v_user_names` view. No AC depends on it. It does not change the verdict, but FR-14 is only partly delivered and is tracked as follow-up for 004. `created_by` is stored on each movement, so the data is not lost.
3. **AC wording versus test numbers (low severity).** AC-6, AC-15 and AC-18 use different figures or text from the spec. Each tests the same logic. Consider aligning the spec text with what is tested.
4. **Weak assertions in 090 (low severity).** AC-4 and AC-9 assert errcode only (null message). AC-1 and AC-6 do not count the exact movements ("exactly one"). AC-3 does not count movements after the refused call.
5. **Pre-existing hard-coded string (not part of 003).** `features/parts/components/parts-used-section.tsx:24` has "No parts recorded against this vehicle." inline, so it is not in `lib/strings.ts`. It comes from 002.

### CLAUDE.md checks

- No hex colours in `features/parts` or `app/app/parts` (grep clean).
- No `any` types. The only `any` matches are the HTML attribute `step="any"` on number inputs.
- Strings: no new inline user-facing text in the 003 files (Issue 5 is pre-existing).
- One Zod schema per form in `features/parts/schema.ts`, with FormData coercion unit-tested.
- Writes go through server actions in `features/parts/actions.ts`. The components do not import supabase clients. Stocktake goes through `fn_stocktake`.
- No new npm dependency.
- Schema changes went into new migrations 0013 and 0014. Types were regenerated.
- `reconciliation-before.md` was captured before 0014 was applied (17:08 versus 17:10 UTC).

## Summary

**Passed (MET):** 20/20 criteria (19 at first verification, plus AC-20 after the clean e2e re-run)
**Failed (NOT MET):** 0/20
**Unverified:** 0/20
**Verdict:** PASS

Follow-ups, none blocking: FR-14's actor column (decide in 004), tightening the weaker 090 assertions, aligning the AC-6/15/18 spec figures with the tests, and moving the one pre-existing inline string from 002.
