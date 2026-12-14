# 003: Spare parts and the stock ledger

Build plan step 3 (parts half). Adds the parts catalogue, stock in and stocktake screens, and makes the movement ledger the only way stock changes. Maintenance records move to change 004.

SpecClaw trail: proposal (deep party review, revised after CHANGES_REQUESTED), spec, design, tasks and verify report are all in `.specclaw/changes/003-parts-stock-ledger/`. **Verify: PASS, 20/20 acceptance criteria.**

## What changes

**Database (migrations 0013, 0014). Already applied to `hrcymuxucnikrrfcmqgj`.**
- `parts.qty_in_stock` now changes only when a row is inserted into `stock_movements`. A trigger refuses direct updates, for every role, including the table owner.
- Movements carry their direction (`adjust_in` / `adjust_out`; the legacy `adjust` is refused) and a `source` (`opening_balance`, `stock_in`, `stocktake`, `maintenance`, `reversal`, `import`). `movement_sign()` is the single definition of each type's sign.
- A part inserted with stock gets an `opening_balance` movement, so the seed, the test helpers and future imports keep working.
- `fn_sync_low_stock_alert` is now the only code that raises or clears a low-stock alert. It replaces `fn_clear_low_stock` and the alert logic inside `fn_deduct_stock`.
- `fn_stocktake(part, counted, expected, reason)`:
  - locks the row while it runs;
  - refuses if stock changed since the form was opened;
  - writes nothing when the count matches;
  - checks the caller's role itself.
- New view `v_part_usage` lists, for each part, which vehicles used it.

**App**
- `/app/parts`: list with search, a category filter and a low-stock filter.
- `/app/parts/new` and `/app/parts/[id]/edit`: create and edit. Stock is not editable after creation.
- `/app/parts/[id]`: detail page with the movement history and the vehicles that used the part, plus Stock in and Stocktake dialogs.
- The Fleet Manager and Editor can write. The Owner can only read. Drivers have no access.

**002 carry-over:** AC-9 (the truncated-history total) and AC-10 ("Alerts not computed yet" in the header) are closed with unit tests.

## Live migration safety

- The 0014 dry run went through the whole pgTAP suite inside rolled-back transactions: **124/124**. Afterwards I confirmed nothing persisted.
- Before and after snapshots (`reconciliation-before.md` and `reconciliation-after.md`) show **all 12 parts' stock figures unchanged**. Every part's stock now equals the sum of its movements.
- 0013 is one-way: Postgres can't drop enum values. The two added values are harmless if unused.

## Checks

| Gate | Result |
|---|---|
| lint, typecheck, `next build` | clean |
| vitest | 181 passed |
| pgTAP (live) | 128/128 |
| Playwright | 43 passed, 5 skipped (parts on the mobile project, skipped by design) |

## Known follow-ups (non-blocking, in verify-report.md)

- **FR-14:** the movement history shows the date but not who made the movement. Profiles RLS hides other users' names from Editors, so this needs a new view. That decision is deferred to change 004.
- A few 090 assertions match only on the error code and could be tightened.
- The e2e tests create `E2E-` parts on the live project. Parts cannot be deleted, so there are 12 of them now.

## Review focus

- `supabase/migrations/0014_stock_ledger.sql`: trigger order and the `app.ledger_write` handshake.
- `features/parts/actions.ts`: role check, then Zod, then the write. Stocktake maps the `stock_changed` hint to the user-facing message.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
