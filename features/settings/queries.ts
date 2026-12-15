import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { parseThresholds, type Thresholds } from '@/lib/domain/thresholds';

/**
 * The current alert thresholds (FR-15). A missing or malformed row shows its
 * default, which is also what fn_setting_int uses (EC-3).
 */
export async function readThresholds(): Promise<Thresholds> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('settings')
    .select('key, value')
    .like('key', 'alert.%');

  if (error !== null) throw error;
  return parseThresholds(data);
}
