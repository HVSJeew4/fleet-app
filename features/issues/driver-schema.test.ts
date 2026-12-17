import { describe, expect, it } from 'vitest';

import { fieldErrorsFrom } from '@/features/trips/schema';

import { reportIssueSchema } from './driver-schema';

/**
 * Change 006-issue-reporting / T4. Spec AC-9 (driver part), FR-6.
 */

const report = (extra: Record<string, unknown> = {}) => ({
  id: '80000000-0000-4000-8000-000000000001',
  trip_id: '60000000-0000-4000-8000-000000000001',
  reported_at: '2026-12-15T11:00:00.000+01:00',
  category: 'tyres',
  severity: 'minor',
  description: 'Slow puncture, rear left',
  fixed_by_driver: false,
  ...extra,
});

function errorsOf(payload: unknown): Record<string, string> {
  const r = reportIssueSchema.safeParse(payload);
  return r.success ? {} : fieldErrorsFrom(r.error);
}

describe('reportIssueSchema', () => {
  it('accepts a report with only the required fields', () => {
    expect(reportIssueSchema.safeParse(report()).success).toBe(true);
  });

  it('accepts a minor issue fixed by the driver, with notes and cost', () => {
    const r = reportIssueSchema.safeParse(
      report({ fixed_by_driver: true, driver_fix_notes: 'Changed the wheel', driver_cost: 25 })
    );
    expect(r.success).toBe(true);
  });

  it('refuses a fix on a major or vehicle-stopped issue, on fixed_by_driver (AC-9)', () => {
    expect(errorsOf(report({ severity: 'major', fixed_by_driver: true }))).toHaveProperty('fixed_by_driver');
    expect(errorsOf(report({ severity: 'vehicle_stopped', fixed_by_driver: true }))).toHaveProperty(
      'fixed_by_driver'
    );
    expect(reportIssueSchema.safeParse(report({ severity: 'major' })).success).toBe(true);
  });

  it('refuses an empty or blank description (AC-9), and trims it', () => {
    expect(errorsOf(report({ description: '' }))).toHaveProperty('description');
    expect(errorsOf(report({ description: '   ' }))).toHaveProperty('description');
    expect(errorsOf(report({ description: 'x'.repeat(1001) }))).toHaveProperty('description');
    const r = reportIssueSchema.safeParse(report({ description: '  Brakes squeal  ' }));
    expect(r.success && r.data.description).toBe('Brakes squeal');
  });

  it('refuses a negative cost (AC-9)', () => {
    expect(errorsOf(report({ fixed_by_driver: true, driver_cost: -1 }))).toHaveProperty('driver_cost');
    expect(reportIssueSchema.safeParse(report({ fixed_by_driver: true, driver_cost: 0 })).success).toBe(true);
  });

  it('turns blank or null optional values into undefined', () => {
    const r = reportIssueSchema.safeParse(
      report({ location_text: '  ', odometer_km: null, driver_fix_notes: '', driver_cost: null })
    );
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.location_text).toBeUndefined();
      expect(r.data.odometer_km).toBeUndefined();
      expect(r.data.driver_fix_notes).toBeUndefined();
      expect(r.data.driver_cost).toBeUndefined();
    }
  });

  it('does not coerce strings to numbers (a JSON payload)', () => {
    expect(errorsOf(report({ odometer_km: '412000' }))).toHaveProperty('odometer_km');
    expect(errorsOf(report({ fixed_by_driver: true, driver_cost: '25' }))).toHaveProperty('driver_cost');
  });

  it('refuses a fractional or negative odometer, a long location and long notes', () => {
    expect(errorsOf(report({ odometer_km: 1.5 }))).toHaveProperty('odometer_km');
    expect(errorsOf(report({ odometer_km: -1 }))).toHaveProperty('odometer_km');
    expect(errorsOf(report({ location_text: 'x'.repeat(121) }))).toHaveProperty('location_text');
    expect(errorsOf(report({ fixed_by_driver: true, driver_fix_notes: 'x'.repeat(501) }))).toHaveProperty(
      'driver_fix_notes'
    );
  });

  it('refuses an unknown category or severity, a missing flag and a time without offset', () => {
    expect(errorsOf(report({ category: 'wipers' }))).toHaveProperty('category');
    expect(errorsOf(report({ severity: 'critical' }))).toHaveProperty('severity');
    expect(errorsOf(report({ fixed_by_driver: undefined }))).toHaveProperty('fixed_by_driver');
    expect(errorsOf(report({ reported_at: '2026-12-15T11:00:00' }))).toHaveProperty('reported_at');
  });
});
