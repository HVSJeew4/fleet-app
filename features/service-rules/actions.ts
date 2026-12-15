'use server';

import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { authorizeRole, NotPermittedError, RULE_WRITE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  serviceRuleFromFormData,
  serviceRuleSchema,
  type RuleFieldErrors,
  type RuleFormState,
} from './schema';

/**
 * Add or edit a service rule.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-15, FR-16, EC-8. Design D4, D9.
 *
 * authorizeRole, then Zod, then the write under the caller's session. The
 * service_rules trigger recomputes the affected vehicles inside the same
 * statement, so the redirect lands on fresh levels. Rules are deactivated
 * (is_active) rather than deleted from the UI.
 */

const SETTINGS_PATH = '/app/settings';

function fieldErrorsFrom(error: z.ZodError): RuleFieldErrors {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out as RuleFieldErrors;
}

export async function saveServiceRule(
  _previous: RuleFormState,
  formData: FormData
): Promise<RuleFormState> {
  try {
    await authorizeRole(RULE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: strings.settings.errors.forbidden };
    throw error;
  }

  const idRaw = formData.get('id');
  const id = typeof idRaw === 'string' && idRaw !== '' ? z.guid().safeParse(idRaw) : null;
  if (id !== null && !id.success) return { error: strings.settings.errors.notFound };

  const parsed = serviceRuleSchema.safeParse(serviceRuleFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const result =
    id === null
      ? await supabase.from('service_rules').insert(parsed.data).select('id, vehicle_id')
      : await supabase.from('service_rules').update(parsed.data).eq('id', id.data).select('id, vehicle_id');

  if (result.error !== null) {
    if (result.error.code === '23505') {
      return { fieldErrors: { service_type: strings.settings.errors.duplicate } };
    }
    if (result.error.code === '42501') return { error: strings.settings.errors.forbidden };
    return { error: strings.errors.saveFailed };
  }
  // An update RLS filtered out changes no row and raises nothing.
  if ((result.data ?? []).length === 0) return { error: strings.settings.errors.notFound };

  revalidatePath('/app', 'layout');
  redirect(SETTINGS_PATH as Route);
}
