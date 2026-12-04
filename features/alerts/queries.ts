import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import type { AlertLevel } from '@/lib/db';

/**
 * A vehicle's open alerts.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-25. Decisions D4, D6.
 *
 * Owned here because change 005 owns the alert engine.
 *
 * Only open alerts: a cleared alert is history, and the section is answering
 * "what is wrong with this truck now". The ordering is by severity first, so
 * the worst thing is the first thing read — and because fn_alert_level_rank
 * is a database function, the ordering is done in SQL rather than by sorting
 * the level names here (CLAUDE.md rule 3).
 */

export const ALERTS_PAGE_SIZE = 20;

export interface AlertSummary {
  id: string;
  alert_type: string;
  level: AlertLevel;
  title: string;
  message: string | null;
  created_at: string;
  acknowledged_at: string | null;
}

export async function openAlerts(vehicleId: string): Promise<SectionResult<AlertSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('alerts')
      .select('id, alert_type, level, title, message, created_at, acknowledged_at', {
        count: 'exact',
      })
      .eq('vehicle_id', vehicleId)
      .is('cleared_at', null)
      .order('created_at', { ascending: false })
      .limit(ALERTS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
