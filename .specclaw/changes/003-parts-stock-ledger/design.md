# Design: Spare parts and the stock ledger

**Change:** 003-parts-stock-ledger
**Created:** 2026-12-14

## Technical Approach

The work comes in three layers, built bottom-up.

1. **Database.** Two migrations:
   - `0013` adds the enum values. It is a separate file because Postgres
     cannot use an enum value in the same transaction that adds it.
   - `0014` contains the ledger: the new columns, `movement_sign`,
     reconciliation, the movement trigger, the guard on direct stock edits,
     the single low-stock evaluator, `fn_stocktake`, and the `v_part_usage`
     view.

   pgTAP file `090_stock_ledger.sql` holds AC-1 … AC-10, checked against
   known expected numbers.
2. **Module.** `features/parts/` follows 002's D6 layout:
   - `schema.ts` holds three schemas (part, stock-in, stocktake);
   - `actions.ts` holds four actions (create, update, stock in, stocktake);
   - `queries.ts` holds the list, detail, movements and usage queries;
   - `components/` holds the UI.
3. **Routes:**
   - `app/app/parts/page.tsx` (list)
   - `parts/new/page.tsx`
   - `parts/[id]/page.tsx` (detail, with stock-in and stocktake dialogs)
   - `parts/[id]/edit/page.tsx`

## Architecture

```
form ──► server action ──authorizeRole──► Zod ──► supabase (user session, RLS)
                                                   │
               insert stock_movements ◄────────────┤  (stock in)
               rpc fn_stocktake ◄──────────────────┘  (stocktake: lock, check expected, insert movement)
                        │
     trg stock_movements_apply (AFTER INSERT, security definer)
        ├─ set_config('app.ledger_write','on', true)
        ├─ update parts set qty_in_stock = qty_in_stock + movement_sign(type)*quantity
        ├─ set_config('app.ledger_write','off', true)
        └─ fn_sync_low_stock_alert(part_id)

trg parts_guard_stock (BEFORE UPDATE OF qty_in_stock): raise unless app.ledger_write = 'on'
trg parts_opening_stash (BEFORE INSERT): stash NEW.qty_in_stock, set it to 0
trg parts_opening_balance (AFTER INSERT): stashed qty <> 0 → insert opening_balance movement
trg parts_min_stock_alert (AFTER UPDATE OF min_stock): fn_sync_low_stock_alert(id)
fn_deduct_stock (existing, maintenance_parts AFTER INSERT): now ONLY inserts the out movement
```

How the stash works: the BEFORE INSERT trigger cannot reach the AFTER INSERT
trigger directly. So it saves the requested quantity in the transaction-local
setting `app.opening_qty.<id>`, and the AFTER INSERT trigger reads and clears
it. That keeps the seed, the test helpers (`010_helpers.sql`) and change
007's import working, since all of them insert parts with a quantity. All
three keep their meaning, and the ledger stays complete.

The guard flag: `app.ledger_write` is a transaction-local GUC set only inside
the security-definer movement trigger. PostgREST exposes only the `public`
schema, so a client cannot call `set_config`. That makes the flag an internal
handshake, not a security boundary. RLS on `stock_movements` is the boundary.

## File Changes Map

| File | Action | Description |
|------|--------|-------------|
| supabase/migrations/0013_movement_type_values.sql | create | `alter type movement_type add value 'adjust_in'`, `'adjust_out'` |
| supabase/migrations/0014_stock_ledger.sql | create | source enum and columns, supplier, movement_sign, reconciliation, triggers, fn_sync_low_stock_alert, fn_stocktake, v_part_usage; drop fn_clear_low_stock and its trigger; redefine fn_deduct_stock |
| supabase/tests/090_stock_ledger.sql | create | AC-1 … AC-10 |
| supabase/tests/050_rls_parts_settings.sql | modify | line 110 sets stock directly; replace it with an `in` movement (behaviour under test unchanged) |
| supabase/seed.sql | modify | the low-stock demo `update parts set qty_in_stock = 2` becomes an `adjust_out` stocktake movement |
| scripts/reconcile-stock.sql | create | read-only reconciliation query (before and after) |
| lib/database.types.ts | regenerate | `npm run gen:types:remote` |
| lib/db.ts | modify | aliases for MovementType, MovementSource, PartUsage |
| lib/auth.ts | modify | `PARTS_WRITE_ROLES = ['fleet_manager','editor']` |
| lib/strings.ts | modify | `parts.*` strings, `vehicles.detail.alertsNotComputed` |
| features/parts/schema.ts (+ .test.ts) | create | partSchema, stockInSchema, stocktakeSchema, FormData parsers |
| features/parts/actions.ts (+ .test.ts) | create | createPart, updatePart, stockIn, stocktake |
| features/parts/queries.ts | modify | listParts, getPart, partMovements, partUsage (keep recentPartsUsed) |
| features/parts/components/parts-table.tsx | create | TanStack Table v9 (see learning: useTable/tableFeatures) |
| features/parts/components/part-form.tsx | create | create and edit (opening stock on create only) |
| features/parts/components/stock-in-dialog.tsx | create | |
| features/parts/components/stocktake-dialog.tsx | create | sends `expected` = the stock shown |
| features/parts/components/movement-list.tsx, usage-list.tsx | create | bounded sections reusing features/shared/section |
| app/app/parts/page.tsx, new/page.tsx, [id]/page.tsx, [id]/edit/page.tsx | create | |
| features/shared/section.tsx (+ partial-total.ts/.test.ts) | modify/create | extract `partialTotal` (FR-15) |
| features/vehicles/components/vehicle-header.tsx (+ last-computed.ts/.test.ts) | modify/create | `lastComputedLabel` (FR-16) |
| .specclaw/changes/archive/002-vehicles-documents-detail/spec.md | modify | tighten AC-9/FR-20 wording (agreed 2026-12-07) |
| tests/e2e/parts.spec.ts | create | AC-14 … AC-17 |

## Data Model Changes

```sql
-- 0013
alter type movement_type add value if not exists 'adjust_in';
alter type movement_type add value if not exists 'adjust_out';

-- 0014 (outline)
create type movement_source as enum
  ('opening_balance','stock_in','stocktake','maintenance','reversal','import');
alter table stock_movements
  add column source    movement_source,          -- backfilled, then set not null
  add column source_id uuid,                       -- no FK, by design (D2)
  add column supplier  text;
update stock_movements set source = 'maintenance', source_id = maintenance_record_id
  where movement_type = 'out';
-- EC-7: abort if any other unsourced row exists (in/adjust), so it gets a human decision
alter table stock_movements alter column source set not null,
  add constraint stock_movements_no_legacy_adjust check (movement_type <> 'adjust');

create function movement_sign(movement_type) returns int immutable ...
-- reconciliation (before the apply trigger exists)
insert into stock_movements (part_id, movement_type, quantity, source, reason)
select id, case when diff > 0 then 'adjust_in' else 'adjust_out' end, abs(diff),
       'opening_balance', 'Opening balance (migration 0014)'
from (select p.id, p.qty_in_stock - coalesce(sum(movement_sign(m.movement_type)*m.quantity),0) diff
      from parts p left join stock_movements m on m.part_id = p.id group by p.id) t
where diff <> 0;
```

`fn_stocktake(p_part_id uuid, p_counted numeric, p_expected numeric, p_reason text) returns numeric`:
- runs as `security invoker`;
- checks `auth_role() in ('fleet_manager','editor')`, else raises `insufficient_privilege`;
- if `p_reason` is blank or `p_counted < 0`, raises `invalid_parameter_value`;
- runs `select qty_in_stock … for update`, and if the value differs from `p_expected`, raises `'stock_changed'` (errcode `P0001`, hint `stock_changed`);
- when the delta is 0, returns 0 and writes no row; otherwise inserts an `adjust_in` or `adjust_out` row with `source = 'stocktake'` and the reason, and returns the delta.

`v_part_usage` (`security_invoker`) has these columns: `part_id`, `vehicle_id`,
`registration_no`, `maintenance_record_id`, `date`, `quantity`, `unit_cost`,
`line_total`, `created_at`.

## API Changes

Server actions all return a `FormState` with field errors, following
002's pattern:
- `createPart(prev, FormData)`
- `updatePart(id, prev, FormData)`
- `stockIn(partId, prev, FormData)`
- `stocktake(partId, prev, FormData)`

The new RPC is `fn_stocktake`. The stocktake action maps the `stock_changed`
hint to `strings.parts.stocktake.changed`.

## Key Decisions

- **K1 — Insert-with-quantity is turned into an opening movement, not
  rejected.** This keeps the seed, the test helpers and change 007's import
  correct with no changes to them, and the ledger is still complete (FR-9).
- **K2 — One low-stock evaluator with two callers** (after a movement, and
  after a `min_stock` change). The alternative was a trigger on `parts`
  updates. That would have fired again on the ledger's own update and created
  the double path the architect flagged.
- **K3 — Enum values go in their own migration** (`0013`). Postgres cannot use
  an enum value in the same transaction that adds it, and `db:apply` sends a
  file as one query.
- **K4 — The 002 carry-over is tested as pure functions.** There is no DOM
  test library, and adding one needs approval (CLAUDE.md). Pure helpers test
  the exact branch without any live data (party-po and party-security).
- **K5 — `fn_stocktake` checks the caller's role itself,** so calling it
  directly through PostgREST gives the same result as the action
  (party-security).

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| The live migration changes stock behaviour with no reset available | Before-and-after reconciliation record (AC-11). Reconciliation inserts happen before the apply trigger exists, so no figure moves. Test locally in pgTAP first (`db:test` runs inside a rolled-back transaction) |
| Unexpected legacy `in`/`adjust` rows on the live project | 0014 aborts with a clear message (EC-7). We stop and decide; nothing is guessed |
| The guard breaks an existing writer of `qty_in_stock` | Grep shows the only writers are seed line 646, `050` line 110, and `fn_deduct_stock`. All three change in this change |
| `fn_deduct_stock` behaviour regresses | AC-6 plus the existing `050` low-stock assertions |
| TanStack v9 API drift (learning) | Copy `vehicle-table.tsx`'s usage |

## Grounding sources

- `CLAUDE.md`: "Critical business rules live in Postgres functions/triggers (odometer, service due, stock, alerts…)", which is why stock and the alert live in triggers.
- `CLAUDE.md`: "Ask before adding a new dependency", which led to K4.
- `docs/ARCHITECTURE.md` §6.2: "Parts and stock | Read | Read, write | Read, write | None", which gives NFR-1.
- `.specclaw/learnings.md` L6: "Test the coercion path of every Zod schema that reads FormData", which gives AC-12.
- `.specclaw/learnings.md` L7: "loadSection takes the allowed roles as an argument", followed by the new queries.
