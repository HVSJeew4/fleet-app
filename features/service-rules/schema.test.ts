import { describe, expect, it } from 'vitest';

import { normaliseServiceType, serviceRuleSchema } from './schema';

const VEHICLE = '3f1c2b9a-1d2e-4f5a-8b6c-7d8e9f0a1b2c';
const base = {
  scope: 'type',
  vehicle_type: 'tractor',
  vehicle_id: '',
  service_type: 'engine_oil',
  interval_km: '60000',
  interval_months: '12',
  is_active: 'on',
};

const errorPaths = (input: Record<string, unknown>) => {
  const r = serviceRuleSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

describe('serviceRuleSchema (AC-11)', () => {
  it('accepts a type rule and nulls the vehicle', () => {
    const r = serviceRuleSchema.parse(base);
    expect(r).toEqual({
      vehicle_type: 'tractor',
      vehicle_id: null,
      service_type: 'engine_oil',
      interval_km: 60000,
      interval_months: 12,
      is_active: true,
    });
  });

  it('accepts a vehicle rule with one interval and nulls the type', () => {
    const r = serviceRuleSchema.parse({
      ...base,
      scope: 'vehicle',
      vehicle_id: VEHICLE,
      interval_months: '',
      is_active: undefined,
    });
    expect(r.vehicle_type).toBeNull();
    expect(r.vehicle_id).toBe(VEHICLE);
    expect(r.interval_months).toBeNull();
    expect(r.is_active).toBe(false);
  });

  it('requires at least one interval', () => {
    expect(errorPaths({ ...base, interval_km: '', interval_months: '' })).toContain('interval_km');
  });

  it('requires the field its scope names', () => {
    expect(errorPaths({ ...base, vehicle_type: '' })).toContain('vehicle_type');
    expect(errorPaths({ ...base, scope: 'vehicle' })).toContain('vehicle_id');
    expect(errorPaths({ ...base, scope: 'both' })).toContain('scope');
  });

  it('refuses out-of-range intervals', () => {
    expect(errorPaths({ ...base, interval_km: '0' })).toContain('interval_km');
    expect(errorPaths({ ...base, interval_km: '2000001' })).toContain('interval_km');
    expect(errorPaths({ ...base, interval_km: '1.5' })).toContain('interval_km');
    expect(errorPaths({ ...base, interval_months: '121' })).toContain('interval_months');
  });

  it('normalises the service type and refuses a bad one', () => {
    expect(serviceRuleSchema.parse({ ...base, service_type: ' Engine  Oil ' }).service_type).toBe(
      'engine_oil'
    );
    expect(errorPaths({ ...base, service_type: '1oil' })).toContain('service_type');
    expect(errorPaths({ ...base, service_type: 'oil!' })).toContain('service_type');
  });

  it('normaliseServiceType joins words with underscores', () => {
    expect(normaliseServiceType('Air-fuel filters')).toBe('air_fuel_filters');
  });
});
