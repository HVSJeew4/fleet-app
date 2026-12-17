-- reconcile-stock.sql -- READ-ONLY. Change 003-parts-stock-ledger, spec AC-11.
--
-- Run before applying 0014 (save as reconciliation-before.md) and after
-- (reconciliation-after.md). After 0014 every `diff` must be 0 and every
-- qty_in_stock must equal its "before" value.
--
-- Works both before and after 0014: it does not call movement_sign(), which
-- 0014 creates, and counts legacy `adjust` rows separately (spec EC-7).

select
  p.part_no,
  p.name,
  p.qty_in_stock,
  coalesce(sum(case m.movement_type::text
                 when 'in'         then  m.quantity
                 when 'adjust_in'  then  m.quantity
                 when 'out'        then -m.quantity
                 when 'adjust_out' then -m.quantity
               end), 0)                                    as ledger_sum,
  p.qty_in_stock - coalesce(sum(case m.movement_type::text
                 when 'in'         then  m.quantity
                 when 'adjust_in'  then  m.quantity
                 when 'out'        then -m.quantity
                 when 'adjust_out' then -m.quantity
               end), 0)                                    as diff,
  count(*) filter (where m.movement_type::text = 'adjust') as legacy_adjust_rows
from parts p
left join stock_movements m on m.part_id = p.id
group by p.id, p.part_no, p.name, p.qty_in_stock
order by p.part_no;
