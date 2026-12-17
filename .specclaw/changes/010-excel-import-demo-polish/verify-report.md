# Verify report: 010-excel-import-demo-polish (re-verify after 90a1ac5)

**Verdict: PARTIAL**

This is the second verify. It covers the fixes in 90a1ac5. An independent verifier, which had no edit access and did not run Playwright or touch the live database, wrote everything up to the addendum. The first verify, also PARTIAL, is in git history at ee83635.

The code is sound, and AC-11 is met in source on every screen that shows an alert. Two things keep this from a clean PASS. NFR-2 was never measured, and the verifier found no record of the new AC-11 e2e test being run (see the addendum). The undo confirmation text is accurate but leaves out one refusal condition.

## Gate evidence

| Check | Result | Source |
|---|---|---|
| Lint (`npm run lint`) | clean, exit 0 | run by the verifier |
| Typecheck (`npm run typecheck`) | clean, exit 0 | run by the verifier |
| Vitest (`npx vitest run --reporter=dot`) | 532 of 532 pass, 43 files | run by the verifier. T12 had 523 tests in 42 files; 90a1ac5 added 9 tests and 1 file. |
| `npm run db:test` (pgTAP) | 451 of 451 | relied on status.md T9 and T12. 90a1ac5 changes no SQL. |
| `npm run build` | clean | relied on status.md T12, at 73fa4fc. The tree changed afterwards, so the verifier did not re-confirm the build. See the addendum. |
| Full Playwright, serial, production build | 79 passed, 0 failed, 41 skipped by project split | relied on status.md T12, at 73fa4fc. This predates 90a1ac5. |
| New e2e test `AC-11 (010)` | not run, according to the record the verifier had | See the addendum. |

## Acceptance criteria

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | MET | status.md T1: SheetJS 0.20.3 from the CDN, sha512 compared. |
| AC-2 | MET | status.md T5, the template download test. |
| AC-3 to AC-8 | MET | pgTAP 451 of 451, per status.md T3 and T9. Open notes carried over: no per-sheet `warnings` count (FR-7), no pgTAP for `vin_exists`, and AC-4 is tested on unsorted input only. |
| AC-9, AC-10 | MET | status.md T7 and T9. |
| AC-11 | MET in source; the verifier had no record of an e2e run | Titles from 0004:396, 0018:113, 0004:738 and 777, and 0010:140 are all handled by `lib/domain/alert-text.ts`. It is used at `alert-inbox.tsx:145,148,152`, `alerts-section.tsx:47,49` and `driver-queries.ts:82`. No other render site shows raw keys. |
| AC-12 | MET | status.md T9, the `dashboard.spec.ts` nav assertion. |
| AC-13 | MET at 73fa4fc | Lint, typecheck and Vitest were re-run after 90a1ac5 and are clean. |
| AC-14 | MET | status.md T11. |

**Is the helper correct?** It handles:
- every `alert_level` value;
- all five `doc_type` values, with any unknown type falling back to the service-type label;
- underscored service keys.

Other alert types (`low_stock`, `issue_reported`, `data_quality`, `fuel_anomaly`, `open_trip_stale`) and titles in any other shape come back unchanged. The helper follows the project rules: no `any`, strings from `lib/strings.ts`, display-only, and no business rule.

The e2e test is weak. It checks only that a title contains no underscore and starts with a capital letter, and it does not check the message text.

**Is the undo text accurate?** The verifier checked it against `0022_import.sql:634-740`. These parts are correct:
- alerts are deleted whether or not they were acknowledged;
- vehicle-level service rules and `service_status` are removed by cascade;
- undo is refused for trips, refuels, issues, later maintenance and later stock movements.

One omission: the text does not mention the refusal when a part from the import was used on a maintenance line (`parts_used`, line 681).

## Findings, by severity

1. **Medium: the AC-11 fix has no live proof** in the record the verifier had. The build and the full e2e gate predate 90a1ac5. Only an e2e run exercises the `driver-queries.ts:75` select and map.
2. **Medium: NFR-2 was never measured.** It requires 2,000 rows per sheet within one request, and 500 maintenance rows in under 10 s. It is recorded in status.md as a deviation the developer accepted. It is a real unmet requirement, not a defect, and it is the reason this verdict is PARTIAL.
3. **Low: the undo text omits the `parts_used` refusal.** An Owner could be refused for a reason the dialog never mentioned.
4. **Low: the display fix leaves the stored text unchanged.** Any export, report or new screen that reads `alerts.title` directly would show raw keys. This is the known trade-off of option 1a.
5. **Notes carried over:**
   - no per-sheet warnings count;
   - the zip guard trusts the sizes the archive declares;
   - AC-4 is tested on unsorted input only;
   - pgTAP has no assertion for `vin_exists` or for a duplicate VIN within one file.

The verifier's words: "If findings 1 and 2 were both closed, I would call this PASS."

## Deviations reviewed

- **NFR-2 not measured:** accepted by the developer, and the only unmet item.
- **Option 1a, display-only alert fix:** reasonable. It needs no migration, and old alerts are covered too.
- **Option 3a, undo text:** accurate apart from finding 3.
- **The T1 to T12 deviations** are unchanged by 90a1ac5.

---

## Addendum by the build agent (2026-12-17), written after this report

- **Finding 1, partly closed.** The tree with 90a1ac5 applied was built cleanly with `npm run build`, and the production server was restarted on that build. A read-only Playwright run then passed **6 of 6**: the new `AC-11 (010)` test and the 5 `import @dry` tests. This happened before the re-verify, but status.md did not record it, so the verifier could not have seen it. It is now recorded there.
  - **Still not run:** the 4 existing alerts tests and the `import @write` test, because they write to the live database. A run would need the developer's go-ahead. The driver-warning path in `driver-queries.ts` therefore still has no e2e run.
- **Finding 3 fixed after this report.** `import.runs.undoBody` now also says undo is refused if a part from the import was used on a maintenance record. This is a text-only change.
- **Finding 2 is unchanged.** NFR-2 is not measured, as the developer decided. The verdict stays **PARTIAL** for that reason.
