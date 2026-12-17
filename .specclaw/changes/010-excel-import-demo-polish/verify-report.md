# Verify report — 010-excel-import-demo-polish

**Verdict: PARTIAL**

An independent verifier (sonnet) checked the work against spec.md, design.md, tasks.md and context.md. It found no security or correctness defects. Two of the spec's requirements are not fully met: one acceptance criterion (AC-11) as written, and one non-functional requirement (NFR-2) that was never measured.

## Gate evidence (T12, commit dd13c7d)

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| Unit tests (Vitest) | 523 of 523 pass |
| RLS and function tests (`npm run db:test`, pgTAP) | 451 of 451 pass |
| Build (`next build`) | clean |
| E2E (Playwright, console and driver projects, 1 worker) | 79 passed, 0 failed, 41 skipped by project split; 22.0 min |

The live database was snapshotted before and after the gate:

- **Unchanged:** vehicles 50, documents 151, maintenance 377, profiles.
- **Expected changes from the @write tests:**
  - parts 84 → 88;
  - stock movements 215 → 225;
  - trips 1514 → 1519;
  - refuels 2930 → 2932;
  - issues 108 → 112;
  - unacknowledged alerts 427 → 426.
- **Import runs 1 → 2.** Both runs have been undone.

## Acceptance criteria

All are **MET** except AC-11.

- **AC-11 — NOT MET as written.** The FR-16 scope is met: the nav labels are fixed, the Users page is built, and Trips and fuel goes to the Trips report. But alert titles still show raw service-type keys, for example "engine_oil overdue". The title is built in SQL:
  - at `supabase/migrations/0004_functions.sql:396`, by `format('%s %s', v_rule.service_type, v_level)`;
  - at `supabase/migrations/0018_alert_engine_schedule.sql:113`.

  The message text is built the same way. The UI shows the title as stored:
  - at `features/alerts/components/alert-inbox.tsx:144,147`;
  - at `features/alerts/components/alerts-section.tsx:46`.

  design.md lists this as a risk, but status.md does not record it as a deviation.

## Findings

1. **Alert titles show raw keys** (see AC-11 above). Non-blocking.
2. **NFR-2 timing was not measured.** NFR-2 requires 2,000 rows to import, and 500 maintenance rows to finish in under 10 s. No timing run was done. Measuring it needs a dry run on the live project inside a rolled-back transaction. Non-blocking.
3. **Undo removes more than it says.** Through `on delete cascade`, undo also deletes vehicle-level `service_rules`, and it deletes alerts, including acknowledged ones. The confirm text does not mention this. Two possible fixes:
   - undo refuses when the vehicle has its own rules (a `has_vehicle_rules` check, which needs a new migration);
   - or the confirm text says what will be removed.

   Non-blocking.
4. **Note:** the result counts have no per-sheet warnings count, which FR-7 calls for.
5. **Note:** the zip guard trusts the sizes the archive declares. This was accepted in design.
6. **Note:** AC-4 is tested on unsorted input only.
7. **Note:** pgTAP has no assertion for `vin_exists`, or for the same VIN appearing twice in one file.

## Deviations

The verifier reviewed every deviation recorded in status.md and accepted all of them. These include:

- `cellToDate` does its own serial-to-date conversion, because SheetJS `SSF` is typed `any`;
- the import form submits through `onSubmit`, because of how React 19 resets forms;
- the gate's T7 snapshot slip, which is disclosed.

## Follow-up (2026-12-17)

The developer's decisions on the findings:

- **Finding 1:** fixed in display (option 1a). See status.md.
- **Finding 3:** the confirmation text now names everything undo deletes (option 3a).
- **Finding 2:** NFR-2 is recorded as a deviation. It was not measured.

This report will be re-run after the fixes.
