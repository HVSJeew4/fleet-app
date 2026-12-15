import 'server-only';

import { createClient } from '@/lib/supabase/server';

/**
 * Display names for a page's worth of user ids.
 *
 * Change 004-maintenance-records / T4, T5. Spec FR-14, design key decision 5.
 *
 * One query against v_user_names per page, not a join: the view has no FK for
 * PostgREST to embed. The view returns rows only to active console roles, so a
 * driver gets an empty map and every author reads as unknown. Callers show
 * strings.common.unknownUser for an id that is missing from the map.
 */
export async function userNames(ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => id !== null && id !== ''))];
  const names = new Map<string, string>();
  if (unique.length === 0) return names;

  const supabase = await createClient();
  const { data, error } = await supabase.from('v_user_names').select('id, full_name').in('id', unique);

  if (error !== null) throw error;
  for (const row of data ?? []) {
    if (row.id !== null && row.full_name !== null && row.full_name !== '') {
      names.set(row.id, row.full_name);
    }
  }
  return names;
}
