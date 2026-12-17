import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

import type { ReportRange } from './schema';

/**
 * A vehicle's events for the report timeline.
 *
 * Change 008-dashboards-reports / T4. Spec FR-3, FR-8. Design D9.
 *
 * fn_vehicle_timeline orders newest first and stops at 500 rows, so `total`
 * here is the rows returned; the page says when the cap was reached.
 */

export const TIMELINE_CAP = 500;

export const TIMELINE_KINDS = ['maintenance', 'issue', 'trip', 'refuel', 'document', 'alert'] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

export interface TimelineEvent {
  at: string;
  kind: TimelineKind;
  title: string | null;
  detail: string | null;
  amount: number | null;
  ref_id: string;
}

function isKind(value: string): value is TimelineKind {
  return (TIMELINE_KINDS as readonly string[]).includes(value);
}

export async function vehicleTimeline(
  vehicleId: string,
  range: ReportRange
): Promise<SectionResult<TimelineEvent>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('fn_vehicle_timeline', {
      p_vehicle_id: vehicleId,
      p_from: range.from,
      p_to: range.to,
    });
    if (error !== null) throw error;

    const rows: TimelineEvent[] = (data ?? []).flatMap((r) =>
      isKind(r.kind)
        ? [
            {
              at: r.at,
              kind: r.kind,
              // The generated type says string, but the SQL returns null for
              // the columns a kind does not use.
              title: r.title ?? null,
              detail: r.detail ?? null,
              amount: r.amount ?? null,
              ref_id: r.ref_id,
            },
          ]
        : []
    );

    return { rows, total: rows.length };
  });
}
