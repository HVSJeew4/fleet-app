import { describe, expect, it } from 'vitest';

import { documentFromFormData, documentSchema } from './schema';

/**
 * Change 002-vehicles-documents-detail / T11.
 */

const vehicleId = '00000000-0000-0000-0000-00000000a001';

const valid = {
  vehicle_id: vehicleId,
  doc_type: 'insurance',
  expiry_date: '2027-03-31',
};

describe('documentSchema', () => {
  it('accepts the minimum a document needs', () => {
    const parsed = documentSchema.parse(valid);
    expect(parsed.doc_type).toBe('insurance');
    expect(parsed.expiry_date).toBe('2027-03-31');
  });

  // Spec EC-05. A certificate on file with no recorded expiry is a real case:
  // it is unknown, not fine, and the database models it as null rather than
  // refusing the row.
  it('accepts a document with no expiry date', () => {
    const parsed = documentSchema.parse({ ...valid, expiry_date: '' });
    expect(parsed.expiry_date).toBeUndefined();
  });

  it('refuses a document type that is not one of the five', () => {
    const result = documentSchema.safeParse({ ...valid, doc_type: 'mot' });
    expect(result.success).toBe(false);
  });

  it('refuses a missing document type', () => {
    const result = documentSchema.safeParse({ ...valid, doc_type: '' });
    expect(result.success).toBe(false);
  });

  it('refuses a vehicle id that is not a uuid', () => {
    const result = documentSchema.safeParse({ ...valid, vehicle_id: 'nope' });
    expect(result.success).toBe(false);
  });

  it('refuses a date that is not ISO', () => {
    const result = documentSchema.safeParse({ ...valid, expiry_date: '31/03/2027' });
    expect(result.success).toBe(false);
  });

  // Mirrors vehicle_documents_dates_ck. The constraint is the guarantee; this
  // is so the person sees a sentence rather than a Postgres error.
  it('refuses an expiry date before the issue date', () => {
    const result = documentSchema.safeParse({
      ...valid,
      issue_date: '2027-01-01',
      expiry_date: '2026-12-31',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['expiry_date']);
    }
  });

  it('accepts an expiry date equal to the issue date', () => {
    const parsed = documentSchema.parse({
      ...valid,
      issue_date: '2027-01-01',
      expiry_date: '2027-01-01',
    });
    expect(parsed.expiry_date).toBe('2027-01-01');
  });

  it('accepts an issue date with no expiry', () => {
    const parsed = documentSchema.parse({
      ...valid,
      issue_date: '2027-01-01',
      expiry_date: '',
    });
    expect(parsed.issue_date).toBe('2027-01-01');
    expect(parsed.expiry_date).toBeUndefined();
  });

  it.each(['provider', 'reference_no', 'notes'] as const)(
    'turns a blank %s into undefined rather than an empty string',
    (field) => {
      const parsed = documentSchema.parse({ ...valid, [field]: '' });
      expect(parsed[field]).toBeUndefined();
    }
  );

  // Decision D2: a renewal is a new row. An id posted alongside the form must
  // not be able to turn an insert into an overwrite of the superseded one.
  it('ignores an id posted alongside the form', () => {
    const parsed = documentSchema.parse({ ...valid, id: vehicleId });
    expect(parsed).not.toHaveProperty('id');
  });
});

describe('documentFromFormData', () => {
  it('reads every field the schema expects', () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(valid)) form.set(k, v);

    expect(documentSchema.safeParse(documentFromFormData(form)).success).toBe(true);
  });

  it('does not carry across a field the form does not own', () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(valid)) form.set(k, v);
    form.set('id', vehicleId);

    expect(documentFromFormData(form)).not.toHaveProperty('id');
  });
});
