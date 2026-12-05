'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { authorizeRole, NotPermittedError, VEHICLE_WRITE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  vehicleActiveSchema,
  vehicleFromFormData,
  vehicleSchema,
  type VehicleFieldErrors,
  type VehicleFormState,
} from './schema';

/**
 * Writes for vehicles.
 *
 * Change 002-vehicles-documents-detail / T8. Spec FR-11, FR-12, FR-26.
 *
 * Three actions, and deliberately no fourth. There is no deleteVehicle:
 * BRD section 6 says the system never deletes, migration 0009 removed the
 * grant, and an action that would always be refused is worse than no action —
 * it reads like a feature that is merely broken.
 *
 * Each action does the same three things in the same order:
 *
 *   1. authorizeRole, before anything else. A server action is a public POST
 *      endpoint; the form around it is not a gate (ARCHITECTURE 6.4).
 *   2. Zod on the server, whatever the browser already checked
 *      (CLAUDE.md rule 5).
 *   3. The write, under the caller's session, so RLS still decides.
 *
 * Status is absent from all of this on purpose. Triggers own it — a trip
 * opening sets on_trip, a breakdown sets broken_down (CLAUDE.md rule 3) —
 * except for the one transition a person makes, which is setVehicleActive.
 */

const VEHICLES_PATH = '/app/vehicles';

/**
 * Shape a Zod failure into the per-field messages the form renders.
 *
 * Reads `issues` rather than z.flattenError: the schema transforms several
 * fields, so its output keys are not the form's input keys and the flattened
 * map comes back typed as empty. The first message per field is the one shown
 * — a box with three sentences under it is a box nobody reads.
 */
function fieldErrorsFrom(error: z.ZodError): VehicleFieldErrors {
  const out: VehicleFieldErrors = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) {
      out[key as keyof VehicleFieldErrors] = issue.message;
    }
  }

  return out;
}

/**
 * Turn a Postgres error into something a person can act on.
 *
 * Only the cases the form can actually cause are named. Everything else gets
 * the generic message: a raw Postgres string tells a reader about the schema
 * and tells them nothing about their truck.
 *
 * A unique violation comes back against the field that caused it, not as a
 * banner over the form. Spec AC-15 asks for a field-level error on
 * registration, and it is the difference between a form that points at the box
 * to change and one that makes the reader find it: this form has thirteen
 * fields, and two of them are unique.
 */
function writeErrorState(error: { code?: string; message?: string }): VehicleFormState {
  // 23505 unique_violation — registration_no and vin are both unique.
  if (error.code === '23505') {
    const detail = error.message ?? '';
    if (detail.includes('registration_no')) {
      return {
        fieldErrors: {
          registration_no: 'A vehicle with that registration number already exists.',
        },
      };
    }
    if (detail.includes('vin')) {
      return { fieldErrors: { vin: 'A vehicle with that VIN already exists.' } };
    }
    return { error: 'That value is already used by another vehicle.' };
  }

  // 42501 insufficient_privilege — an INSERT that failed WITH CHECK. A denied
  // UPDATE does not land here; it matches no row and is handled below.
  if (error.code === '42501') return { error: strings.errors.notPermitted };

  return { error: strings.errors.saveFailed };
}

export async function createVehicle(
  _previous: VehicleFormState,
  formData: FormData
): Promise<VehicleFormState> {
  try {
    await authorizeRole(VEHICLE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }

  const parsed = vehicleSchema.safeParse(vehicleFromFormData(formData));
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .insert(parsed.data)
    .select('id')
    .maybeSingle();

  if (error !== null) {
    return writeErrorState(error);
  }

  // RLS refused the insert without raising: no row came back.
  if (data === null) {
    return { error: strings.errors.notPermitted };
  }

  revalidatePath(VEHICLES_PATH);
  redirect(`${VEHICLES_PATH}/${data.id}`);
}

export async function updateVehicle(
  _previous: VehicleFormState,
  formData: FormData
): Promise<VehicleFormState> {
  try {
    await authorizeRole(VEHICLE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }

  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) return { error: strings.errors.notFound };

  const parsed = vehicleSchema.safeParse(vehicleFromFormData(formData));
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .update(parsed.data)
    .eq('id', id.data)
    .select('id')
    .maybeSingle();

  if (error !== null) {
    return writeErrorState(error);
  }

  // A denied UPDATE changes zero rows and raises nothing, so "no row came
  // back" is how a refusal looks here. It is also how a deleted vehicle would
  // look, and both answers to the person are the same.
  if (data === null) {
    return { error: strings.errors.notFound };
  }

  revalidatePath(VEHICLES_PATH);
  revalidatePath(`${VEHICLES_PATH}/${id.data}`);
  redirect(`${VEHICLES_PATH}/${id.data}`);
}

/**
 * Retire a vehicle, or put it back in service.
 *
 * This is what replaces deletion (decision D1, FR-12). `inactive` is a
 * terminal state a person chooses; every other status belongs to a trigger,
 * so reactivation returns the vehicle to `active` and lets the next trip or
 * work order move it on from there.
 */
export async function setVehicleActive(formData: FormData): Promise<void> {
  await authorizeRole(VEHICLE_WRITE_ROLES);

  const parsed = vehicleActiveSchema.safeParse({
    id: formData.get('id'),
    active: formData.get('active'),
  });

  if (!parsed.success) throw new Error(strings.errors.saveFailed);

  const supabase = await createClient();
  const { error } = await supabase
    .from('vehicles')
    .update({ status: parsed.data.active ? 'active' : 'inactive' })
    .eq('id', parsed.data.id);

  // This action toggles a status and touches no unique column, so the
  // field-level branch of writeErrorState is unreachable here. Falling back to
  // the generic message rather than asserting that keeps the failure readable
  // if the statement ever grows.
  if (error !== null) {
    const state = writeErrorState(error);
    throw new Error(state.error ?? strings.errors.saveFailed);
  }

  revalidatePath(VEHICLES_PATH);
  revalidatePath(`${VEHICLES_PATH}/${parsed.data.id}`);
}
