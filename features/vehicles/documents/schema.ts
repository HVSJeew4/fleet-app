import { z } from 'zod';

/**
 * The one schema for the document form.
 *
 * Change 002-vehicles-documents-detail / T11. Spec FR-13, FR-14.
 *
 * CLAUDE.md rule 4: used by the form and by the server action.
 *
 * Documents live under features/vehicles/ because they are reached only
 * through a vehicle and own no route of their own (decision D6).
 */

const blankToUndefined = (v: unknown) =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;

const optionalText = z.preprocess(blankToUndefined, z.string().trim().max(200).optional());
const optionalLongText = z.preprocess(blankToUndefined, z.string().trim().max(2000).optional());

export const DOC_TYPES = ['insurance', 'road_tax', 'inspection', 'permit', 'other'] as const;

export const documentSchema = z
  .object({
    vehicle_id: z.guid(),
    doc_type: z.enum(DOC_TYPES, { error: 'Choose a document type.' }),
    provider: optionalText,
    reference_no: optionalText,
    issue_date: z.preprocess(blankToUndefined, z.iso.date('Enter a valid date.').optional()),
    // Spec EC-05: nullable on purpose. A document with no expiry never alerts
    // and is never reported as ok — it is unknown, which is a third thing.
    expiry_date: z.preprocess(blankToUndefined, z.iso.date('Enter a valid date.').optional()),
    notes: optionalLongText,
  })
  // The same rule as the column's vehicle_documents_dates_ck constraint.
  // Checking it here means a person reads a sentence instead of a constraint
  // violation, and the constraint is still the thing that guarantees it.
  .refine(
    (d) =>
      d.issue_date === undefined ||
      d.expiry_date === undefined ||
      d.expiry_date >= d.issue_date,
    { path: ['expiry_date'], message: 'The expiry date cannot be before the issue date.' }
  );

export type DocumentInput = z.infer<typeof documentSchema>;

export type DocumentFieldErrors = Partial<Record<keyof DocumentInput, string>>;

export interface DocumentFormState {
  error?: string;
  fieldErrors?: DocumentFieldErrors;
  ok?: boolean;
}

/**
 * Pull the form's fields out of a FormData.
 *
 * Kept beside the schema so the field list has one home: adding a field and
 * forgetting it here would silently stop saving it, and nothing would fail.
 */
export function documentFromFormData(formData: FormData): Record<string, unknown> {
  const fields = [
    'vehicle_id',
    'doc_type',
    'provider',
    'reference_no',
    'issue_date',
    'expiry_date',
    'notes',
  ] as const;

  return Object.fromEntries(fields.map((f) => [f, formData.get(f) ?? undefined]));
}
