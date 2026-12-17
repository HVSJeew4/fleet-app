'use server';

import { revalidatePath } from 'next/cache';
import type { z } from 'zod';

import { authorizeRole, NotPermittedError, RULE_WRITE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import { readThresholds } from './queries';
import {
  changedThresholds,
  thresholdsFromFormData,
  thresholdsSchema,
  type ThresholdFieldErrors,
  type ThresholdsFormState,
} from './schema';

/**
 * Save the alert thresholds.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-4, FR-17, EC-8. Design D5.
 *
 * Only changed keys are written: each alert.* write re-runs the nightly sweep
 * in the database (settings_alert_resweep), so writing six unchanged rows
 * would sweep six times for nothing.
 */
function fieldErrorsFrom(error: z.ZodError): ThresholdFieldErrors {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out as ThresholdFieldErrors;
}

export async function saveThresholds(
  _previous: ThresholdsFormState,
  formData: FormData
): Promise<ThresholdsFormState> {
  try {
    await authorizeRole(RULE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: strings.settings.errors.forbidden };
    throw error;
  }

  const parsed = thresholdsSchema.safeParse(thresholdsFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const changes = changedThresholds(await readThresholds(), parsed.data);
  if (changes.length === 0) return { ok: true, unchanged: true };

  const supabase = await createClient();
  for (const row of changes) {
    const { error } = await supabase.from('settings').upsert(row, { onConflict: 'key' });
    if (error !== null) {
      if (error.code === '42501') return { error: strings.settings.errors.forbidden };
      return { error: strings.errors.saveFailed };
    }
  }

  revalidatePath('/app', 'layout');
  return { ok: true };
}
