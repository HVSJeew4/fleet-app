import 'server-only';

import { createClient } from '@/lib/supabase/server';

import { countsOf, type SheetCounts } from './report';

/**
 * Recent import runs. Change 010 / T5. Spec FR-13.
 *
 * RLS lets the Owner and the Fleet Manager read import_runs; anyone else gets
 * no rows. Names come from v_user_names, like maintenance's "recorded by".
 */

export interface ImportRun {
  id: string;
  createdAt: string;
  by: string | null;
  fileName: string;
  status: 'imported' | 'undone';
  counts: SheetCounts;
}

export const RECENT_RUNS = 10;

export async function listRecentRuns(): Promise<ImportRun[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('import_runs')
    .select('id, created_at, created_by, file_name, status, counts')
    .order('created_at', { ascending: false })
    .limit(RECENT_RUNS);
  if (error) throw error;

  const ids = [
    ...new Set(data.map((r) => r.created_by).filter((id): id is string => id !== null)),
  ];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: people } = await supabase
      .from('v_user_names')
      .select('id, full_name')
      .in('id', ids);
    for (const p of people ?? [])
      if (p.id !== null && p.full_name !== null) names.set(p.id, p.full_name);
  }

  return data.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    by: r.created_by === null ? null : (names.get(r.created_by) ?? null),
    fileName: r.file_name,
    status: r.status === 'undone' ? 'undone' : 'imported',
    counts: countsOf(r.counts as Partial<SheetCounts>),
  }));
}
