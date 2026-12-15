-- 0019_revoke_alert_writers.sql
-- Change 007-service-rules-alerts, verify finding 1 (BLOCK). Spec FR-6.
--
-- 0018 dropped the direct update policies on alerts, but the alert-writing
-- functions from 0004/0010 are security definer, check no role, and still
-- carried Supabase's default EXECUTE for public, anon and authenticated. Any
-- signed-in user -- and anon -- could raise, rewrite or clear alerts, or run a
-- full sweep, through the API: the same hole by another door.
--
-- Every legitimate caller is a trigger or another security definer function,
-- which runs as the owner and keeps working. No security invoker function and
-- no app RPC calls these (checked: rpc() calls are fn_acknowledge_alerts,
-- fn_driver_trip_*, fn_save_maintenance, fn_stocktake).
--
-- Reversibility:
--   grant execute on function <each below> to public;

revoke all on function fn_raise_alert(alert_type, uuid, text, uuid, alert_level, text, text)
  from public, anon, authenticated;
revoke all on function fn_clear_alerts_for_source(alert_type, text, uuid)
  from public, anon, authenticated;
revoke all on function fn_sync_document_alerts(uuid, doc_type)
  from public, anon, authenticated;
revoke all on function recalc_service_status(uuid)
  from public, anon, authenticated;
revoke all on function fn_nightly_alert_sweep()
  from public, anon, authenticated;
revoke all on function fn_weekly_stale_trip_sweep()
  from public, anon, authenticated;
