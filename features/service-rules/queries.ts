import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import type { AlertLevel, ServiceRuleRow } from '@/lib/db';

/**
 * Service rules and a vehicle's service status.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-13, FR-15. Design D11.
 * Every read runs under the caller's session; RLS decides.
 */

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RuleListRow = Pick<
  ServiceRuleRow,
  'id' | 'vehicle_id' | 'vehicle_type' | 'service_type' | 'interval_km' | 'interval_months' | 'is_active'
> & { registration_no: string | null };

/** Type rules first, then vehicle rules; active before inactive. */
export async function listRules(): Promise<RuleListRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('service_rules')
    .select(
      'id, vehicle_id, vehicle_type, service_type, interval_km, interval_months, is_active, vehicle:vehicles(registration_no)'
    )
    .order('vehicle_id', { ascending: true, nullsFirst: true })
    .order('is_active', { ascending: false })
    .order('service_type', { ascending: true });

  if (error !== null) throw error;
  return (data ?? []).map(({ vehicle, ...r }) => ({
    ...r,
    registration_no: vehicle?.registration_no ?? null,
  }));
}

export async function getRule(id: string): Promise<ServiceRuleRow | null> {
  if (!ID_PATTERN.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from('service_rules').select('*').eq('id', id).maybeSingle();
  if (error !== null) throw error;
  return data;
}

export interface RuleScopeOptions {
  vehicleTypes: string[];
  vehicles: { id: string; registration_no: string }[];
  serviceTypes: string[];
}

/** What the rule form offers: the fleet's vehicle types, vehicles, and known service types. */
export async function ruleScopeOptions(): Promise<RuleScopeOptions> {
  const supabase = await createClient();
  const [vehicles, rules] = await Promise.all([
    supabase
      .from('vehicles')
      .select('id, registration_no, vehicle_type')
      .neq('status', 'inactive')
      .order('registration_no', { ascending: true }),
    supabase.from('service_rules').select('service_type'),
  ]);

  if (vehicles.error !== null) throw vehicles.error;
  if (rules.error !== null) throw rules.error;

  const rows = vehicles.data ?? [];
  return {
    vehicleTypes: [...new Set(rows.map((v) => v.vehicle_type))].sort(),
    vehicles: rows.map(({ id, registration_no }) => ({ id, registration_no })),
    serviceTypes: [...new Set((rules.data ?? []).map((r) => r.service_type))].sort(),
  };
}

export interface VehicleService {
  id: string;
  service_type: string;
  interval_km: number | null;
  interval_months: number | null;
  last_done_date: string | null;
  last_done_km: number | null;
  next_due_date: string | null;
  next_due_km: number | null;
  level: AlertLevel;
}

export const SERVICES_LIMIT = 50;

/** The vehicle page's Services section (FR-13): worst level first. */
export async function vehicleServices(vehicleId: string): Promise<SectionResult<VehicleService>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();
    const { data, error, count } = await supabase
      .from('service_status')
      .select(
        'id, last_done_date, last_done_km, next_due_date, next_due_km, level, rule:service_rules(service_type, interval_km, interval_months)',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('level', { ascending: false })
      .order('next_due_date', { ascending: true, nullsFirst: false })
      .limit(SERVICES_LIMIT);

    if (error !== null) throw error;

    const rows = (data ?? []).map(({ rule, ...s }) => ({
      ...s,
      service_type: rule?.service_type ?? '',
      interval_km: rule?.interval_km ?? null,
      interval_months: rule?.interval_months ?? null,
    }));
    return { rows, total: count ?? rows.length };
  });
}
