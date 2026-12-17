import { describe, expect, it } from 'vitest';

import { normaliseServiceType } from '@/features/service-rules/schema';

import { serviceTypeLabel } from './service-type';

/** Change 010-excel-import-demo-polish / T6. Spec FR-16, AC-11. */

describe('serviceTypeLabel', () => {
  it.each([
    ['engine_oil', 'Engine oil'],
    ['annual_service', 'Annual service'],
    ['tyre_rotation_front_axle', 'Tyre rotation front axle'],
    ['brakes', 'Brakes'],
    ['engine__oil', 'Engine oil'],
    ['adblue_filter_2', 'Adblue filter 2'],
  ])('reads %j as %j', (key, label) => {
    expect(serviceTypeLabel(key)).toBe(label);
  });

  it('leaves already readable text readable', () => {
    expect(serviceTypeLabel('Oil change')).toBe('Oil change');
    expect(serviceTypeLabel('ABS check')).toBe('ABS check');
  });

  it('is empty for null, undefined and blank', () => {
    expect(serviceTypeLabel(null)).toBe('');
    expect(serviceTypeLabel(undefined)).toBe('');
    expect(serviceTypeLabel('')).toBe('');
    expect(serviceTypeLabel('   ')).toBe('');
    expect(serviceTypeLabel('_')).toBe('');
  });

  it('is the display inverse of the normaliser', () => {
    expect(serviceTypeLabel(normaliseServiceType(' Engine  Oil '))).toBe('Engine oil');
    expect(normaliseServiceType(serviceTypeLabel('engine_oil'))).toBe('engine_oil');
  });
});
