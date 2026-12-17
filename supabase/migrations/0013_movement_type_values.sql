-- 0013_movement_type_values.sql
-- Change 003-parts-stock-ledger / T1. Decision D2, spec FR-11.
--
-- `adjust` cannot say whether stock went up or down: quantity is always
-- positive and direction is carried by the type. Two directed values replace it.
--
-- Its own migration because Postgres will not let a transaction use an enum
-- value that the same transaction added, and 0014 uses both (design K3).
--
-- ONE-WAY: Postgres cannot drop an enum value. Rolling back 0014 leaves these
-- two values in place, unused. That is harmless and is the stated rollback.

alter type movement_type add value if not exists 'adjust_in';
alter type movement_type add value if not exists 'adjust_out';
