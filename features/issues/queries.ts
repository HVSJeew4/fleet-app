import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

/**
 * A vehicle's reported issues and breakdowns.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-20, FR-24. Decisions
 * D5, D6, D7.
 *
 * Owned here because change 004 owns issues. The empty state of this section
 * is the one that matters most on the page: "no open issues" is a claim about
 * whether a truck is safe to send out, so a query that failed must never
 * render as an empty list (D5). That is what loadSection's three states are
 * for.
 */

export const ISSUES_PAGE_SIZE = 20;

export interface IssueSummary {
  id: string;
  reported_at: string;
  severity: string;
  status: string;
  category: string;
  description: string;
  odometer_km: number | null;
  fixed_by_driver: boolean;
}

export async function recentIssues(vehicleId: string): Promise<SectionResult<IssueSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('issues')
      .select(
        'id, reported_at, severity, status, category, description, odometer_km, fixed_by_driver',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('reported_at', { ascending: false })
      .limit(ISSUES_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
