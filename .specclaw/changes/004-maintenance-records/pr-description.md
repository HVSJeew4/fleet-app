# 004 — Maintenance records

> **Stacked on #003** (`specclaw/003-parts-stock-ledger`). Review this against
> that branch. Once 003 merges, this PR is re-pointed at `main`.

## What it does

The Fleet Manager and the Editor can now log services and repairs against a
vehicle, with the parts used, and can link a repair to the issue it fixes.
Using a part deducts stock through 003's ledger. Editing a parts line, removing
it, or deleting the record gives that stock back as `reversal` movements.
BRD FR-MNT-01 … 05 and FR-BRK-06.

- `/app/maintenance`: a list filtered by vehicle, date range, category, type and
  min/max cost. All filtering runs in the query, and the count states the true
  total.
- A create and edit form with parts lines:
  - the service type is picked from the active service rules;
  - an open issue can be linked;
  - when `parts_cost` differs from the lines total, a "differs by €X" hint
    appears, but saving is not blocked.
- A detail page with the lines, the linked issue, and the stock movements the
  record caused, each shown as "by <name>".
- The Fleet Manager can delete a record after confirming. The database refuses
  to delete a record linked to an issue.
- A "Log maintenance" button on the vehicle page.
- Part movement history now shows who made each movement (003 FR-14 follow-up).

## Database (migration 0015, applied live)

- **Reversal triggers** on `maintenance_parts` update and delete. A change to
  the unit cost alone moves no stock.
- **`fn_save_maintenance(p_record, p_lines)`** saves a record and its lines
  together and changes only the lines that differ. It is `security definer`, and
  before writing anything it checks:
  - the role and active flag first;
  - every field against an allow-list, so `total_cost` and the audit columns
    are refused;
  - that each line id belongs to the record;
  - that a linked issue is on the same vehicle.

  Editors can remove a line only through this function.
- **A delete guard** refuses a record that has `issue_id` set.
- **`v_user_names`** gives the id and full name to active console roles only.

The migration writes no data. The live stock reconciliation before and after
the apply is identical: 27 parts, every diff 0.

## Verification

**Verdict: PASS, 18 of 18 acceptance criteria.** See `verify-report.md`.

| Check | Result |
|---|---|
| lint, typecheck, `next build` | clean |
| vitest | 215 / 215 |
| pgTAP (live, `db:test`) | 170 / 170 (new: `100_maintenance_save.sql`, 42; `090` tightened to exact figures) |
| Playwright | 46 passed, 8 skipped (mobile project skips console journeys) |

Known follow-ups, none of them blocking:
- `parts.spec.ts:101` (003) has a 5 s wait that flaked once under a slow dev server.
- Downtime times are entered as typed and stored as UTC.
- The part picker is a plain select; a searchable one would need a new dependency.
- e2e runs leave `E2E-` parts in the live project.

## Trail

`.specclaw/changes/004-maintenance-records/`: the proposal, spec, design, tasks,
reconciliation snapshots and the verify report.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
