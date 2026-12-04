'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { authorizeRole, NotPermittedError, VEHICLE_WRITE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  documentFromFormData,
  documentSchema,
  type DocumentFieldErrors,
  type DocumentFormState,
} from './schema';

/**
 * Writes for vehicle documents.
 *
 * Change 002-vehicles-documents-detail / T11. Spec FR-13, FR-14, FR-26.
 *
 * Two actions, and deliberately no delete. A certificate is evidence that a
 * truck was legal on a date; removing it removes the evidence, and migration
 * 0009 took the grant away so the database agrees.
 *
 * Renewal is `addDocument`, not an edit. Overwriting last year's insurance
 * with this year's is a one-way door: the row that proved the vehicle was
 * covered in March is simply gone. Migration 0010 is what makes that
 * affordable — only the current document raises an expiry alert, so keeping
 * history no longer means keeping a permanent red alert beside it.
 *
 * `updateDocument` exists for the other case: a reference number typed wrong.
 * Correcting a document is not renewing one.
 */

function fieldErrorsFrom(error: z.ZodError): DocumentFieldErrors {
  const out: DocumentFieldErrors = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) {
      out[key as keyof DocumentFieldErrors] = issue.message;
    }
  }

  return out;
}

function revalidateVehicle(vehicleId: string): void {
  revalidatePath('/app/vehicles');
  revalidatePath(`/app/vehicles/${vehicleId}`);
}

export async function addDocument(
  _previous: DocumentFormState,
  formData: FormData
): Promise<DocumentFormState> {
  try {
    await authorizeRole(VEHICLE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }

  const parsed = documentSchema.safeParse(documentFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicle_documents')
    .insert(parsed.data)
    .select('id')
    .maybeSingle();

  if (error !== null) return { error: strings.errors.saveFailed };

  // RLS refused the insert without raising: no row came back.
  if (data === null) return { error: strings.errors.notPermitted };

  revalidateVehicle(parsed.data.vehicle_id);
  return { ok: true };
}

export async function updateDocument(
  _previous: DocumentFormState,
  formData: FormData
): Promise<DocumentFormState> {
  try {
    await authorizeRole(VEHICLE_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }

  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) return { error: strings.errors.notFound };

  const parsed = documentSchema.safeParse(documentFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicle_documents')
    .update(parsed.data)
    .eq('id', id.data)
    .select('id')
    .maybeSingle();

  if (error !== null) return { error: strings.errors.saveFailed };

  // A denied UPDATE changes zero rows and raises nothing, so "no row came
  // back" is what a refusal looks like here.
  if (data === null) return { error: strings.errors.notFound };

  revalidateVehicle(parsed.data.vehicle_id);
  return { ok: true };
}
