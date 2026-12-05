import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import type { Views } from '@/lib/db';

/**
 * The parts fitted to one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14, corrected during verification.
 * Spec FR-23, FR-24, AC-16. Decisions D3, D6, D7.
 *
 * Owned here because change 003 owns parts and stock.
 *
 * Reads v_vehicle_parts_used (migration 0012), not maintenance_parts. The view
 * carries two things worth having: `line_total`, so no component multiplies a
 * quantity by a unit cost (CLAUDE.md rule 3), and `vehicle_id`, which
 * maintenance_parts does not have -- a part is fitted during a maintenance
 * record, and the record is what belongs to the vehicle. Filtering used to go
 * through an embedded `maintenance_records!inner` join, which is one typo away
 * from returning every part line in the fleet.
 */

export const PARTS_PAGE_SIZE = 20;

export type PartUsedSummary = Views<'v_vehicle_parts_used'>;

export async function recentPartsUsed(
  vehicleId: string
): Promise<SectionResult<PartUsedSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('v_vehicle_parts_used')
      .select('*', { count: 'exact' })
      .eq('vehicle_id', vehicleId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(PARTS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
