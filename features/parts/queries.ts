import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

/**
 * The parts fitted to one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-23, FR-24. Decisions
 * D6, D7.
 *
 * Owned here because change 003 owns parts and stock.
 *
 * maintenance_parts has no vehicle_id of its own -- a part is fitted during a
 * maintenance record, and the record is what belongs to the vehicle. The
 * `!inner` join is what makes the filter possible and is also what keeps the
 * result bounded: without it PostgREST would return every part line and
 * filter nothing.
 */

export const PARTS_PAGE_SIZE = 20;

export interface PartUsedSummary {
  id: string;
  quantity: number;
  unit_cost: number;
  parts: { name: string; part_no: string | null; unit: string } | null;
  maintenance_records: { date: string; vehicle_id: string } | null;
}

export async function recentPartsUsed(
  vehicleId: string
): Promise<SectionResult<PartUsedSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('maintenance_parts')
      .select(
        'id, quantity, unit_cost, parts!inner(name, part_no, unit), maintenance_records!inner(date, vehicle_id)',
        { count: 'exact' }
      )
      .eq('maintenance_records.vehicle_id', vehicleId)
      .order('created_at', { ascending: false })
      .limit(PARTS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
