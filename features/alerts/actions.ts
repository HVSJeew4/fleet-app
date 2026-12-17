'use server';

import { revalidatePath } from 'next/cache';

import { ALERT_ACK_ROLES, authorizeRole, NotPermittedError } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import { ackIdsFromFormData, ackIdsSchema, type AckState } from './schema';

/**
 * Acknowledge one or more alerts.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-6, FR-9, FR-14. Design D7, D12.
 *
 * The only write path to alerts from the app: 0018 dropped the direct update
 * policies, and fn_acknowledge_alerts changes the two acknowledgement columns
 * and nothing else. Already-acknowledged or cleared ids are skipped by the
 * function, so a double click is harmless.
 */
export async function acknowledgeAlerts(_previous: AckState, formData: FormData): Promise<AckState> {
  try {
    await authorizeRole(ALERT_ACK_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: strings.alerts.errors.forbidden };
    throw error;
  }

  const parsed = ackIdsSchema.safeParse(ackIdsFromFormData(formData));
  if (!parsed.success) return { error: strings.alerts.errors.nothingSelected };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('fn_acknowledge_alerts', { p_ids: parsed.data.ids });

  if (error !== null) {
    if (error.code === '42501') return { error: strings.alerts.errors.forbidden };
    return { error: strings.errors.saveFailed };
  }

  // The bell lives in the console layout, so the whole console revalidates.
  revalidatePath('/app', 'layout');
  return { ok: true, count: data ?? 0 };
}
