'use server';

import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import {
  authorizeRole,
  MAINTENANCE_DELETE_ROLES,
  MAINTENANCE_WRITE_ROLES,
  NotPermittedError,
} from '@/lib/auth';
import type { UserRole } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  maintenanceFromFormData,
  maintenanceSchema,
  type MaintenanceDeleteState,
  type MaintenanceFieldErrors,
  type MaintenanceFormState,
} from './schema';

/**
 * Writes for maintenance records.
 *
 * Change 004-maintenance-records / T4. Spec FR-4, FR-5, FR-8, NFR-1, AC-13.
 *
 * Same order as every action since change 002: authorizeRole, then Zod on the
 * server, then the write under the caller's session. A record and its lines
 * are saved by fn_save_maintenance in one transaction (design D2); the
 * function repeats the role check and allow-lists every key, so total_cost and
 * the audit columns are never sent from here.
 */

const MAINTENANCE_PATH = '/app/maintenance';
const VEHICLES_PATH = '/app/vehicles';

function fieldErrorsFrom(error: z.ZodError): MaintenanceFieldErrors {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out as MaintenanceFieldErrors;
}

async function guard(roles: readonly UserRole[]): Promise<{ error: string } | null> {
  try {
    await authorizeRole(roles);
    return null;
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }
}

type DbError = { code?: string; message?: string; hint?: string };

function saveError(error: DbError): MaintenanceFormState {
  if (error.code === '42501') return { error: strings.maintenance.errors.forbidden };
  if (error.code === '22023') return { error: strings.maintenance.errors.invalidPayload };
  if (error.code === 'P0002') return { error: strings.maintenance.errors.notFound };
  return { error: strings.errors.saveFailed };
}

export async function saveMaintenance(
  _previous: MaintenanceFormState,
  formData: FormData
): Promise<MaintenanceFormState> {
  const refused = await guard(MAINTENANCE_WRITE_ROLES);
  if (refused) return refused;

  const parsed = maintenanceSchema.safeParse(maintenanceFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const { lines, id, ...fields } = parsed.data;
  // Every record key goes, nulls included, so a cleared field is cleared.
  const p_record = id === undefined ? fields : { id, ...fields };
  const p_lines = lines.map((l) =>
    l.id === undefined
      ? { part_id: l.part_id, quantity: l.quantity, unit_cost: l.unit_cost }
      : { id: l.id, part_id: l.part_id, quantity: l.quantity, unit_cost: l.unit_cost }
  );

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('fn_save_maintenance', { p_record, p_lines });

  if (error !== null) return saveError(error);
  if (typeof data !== 'string' || data === '') return { error: strings.errors.saveFailed };

  revalidatePath(MAINTENANCE_PATH);
  revalidatePath(`${MAINTENANCE_PATH}/${data}`);
  revalidatePath(`${VEHICLES_PATH}/${fields.vehicle_id}`);
  // The routes arrive in T6; `as Route` keeps typedRoutes satisfied until then.
  redirect(`${MAINTENANCE_PATH}/${data}` as Route);
}

export async function deleteMaintenance(
  _previous: MaintenanceDeleteState,
  formData: FormData
): Promise<MaintenanceDeleteState> {
  const refused = await guard(MAINTENANCE_DELETE_ROLES);
  if (refused) return refused;

  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) return { error: strings.maintenance.errors.notFound };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('maintenance_records')
    .delete()
    .eq('id', id.data)
    .select('id, vehicle_id');

  if (error !== null) {
    // D3: a record that fixes an issue is edited, not deleted.
    if (error.hint === 'linked_issue') return { error: strings.maintenance.errors.linkedIssue };
    if (error.code === '42501') return { error: strings.maintenance.errors.forbidden };
    return { error: strings.errors.saveFailed };
  }
  // A delete RLS filters out matches no row and raises nothing.
  const deleted = data?.[0];
  if (deleted === undefined) return { error: strings.maintenance.errors.notFound };

  revalidatePath(MAINTENANCE_PATH);
  revalidatePath(`${MAINTENANCE_PATH}/${deleted.id}`);
  revalidatePath(`${VEHICLES_PATH}/${deleted.vehicle_id}`);
  redirect(MAINTENANCE_PATH as Route);
}
