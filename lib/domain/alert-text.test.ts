import { describe, expect, it } from 'vitest';

import { alertMessage, alertTitle } from './alert-text';

/** Change 010-excel-import-demo-polish, verify finding 1 (AC-11). */

describe('alertTitle', () => {
  it.each([
    ['service_due', 'engine_oil overdue', 'Engine oil overdue'],
    ['service_due', 'annual_service upcoming', 'Annual service upcoming'],
    ['service_due', 'brakes due', 'Brakes due'],
    ['document_expiry', 'road_tax expired', 'Road tax expired'],
    ['document_expiry', 'insurance upcoming', 'Insurance upcoming'],
  ])('%s %j reads %j', (alert_type, title, expected) => {
    expect(alertTitle({ alert_type, title })).toBe(expected);
  });

  it('leaves other alert types alone', () => {
    const low = { alert_type: 'low_stock', title: 'Low stock: Oil filter' };
    expect(alertTitle(low)).toBe('Low stock: Oil filter');
    const odo = { alert_type: 'data_quality', title: 'Odometer reading lower than last recorded' };
    expect(alertTitle(odo)).toBe(odo.title);
  });

  it('leaves titles that are not "<key> <level>" alone', () => {
    expect(alertTitle({ alert_type: 'service_due', title: 'engine_oil' })).toBe('engine_oil');
    expect(alertTitle({ alert_type: 'service_due', title: 'Oil check soon' })).toBe('Oil check soon');
  });
});

describe('alertMessage', () => {
  it('labels the service key at the start', () => {
    expect(
      alertMessage({ alert_type: 'service_due', title: '', message: 'engine_oil due at 120000 km or 2027-01-10.' }),
    ).toBe('Engine oil due at 120000 km or 2027-01-10.');
  });

  it('leaves null and other alert types alone', () => {
    expect(alertMessage({ alert_type: 'service_due', title: '', message: null })).toBeNull();
    expect(alertMessage({ alert_type: 'document_expiry', title: '', message: 'Expires 2027-01-10.' })).toBe(
      'Expires 2027-01-10.',
    );
  });
});
