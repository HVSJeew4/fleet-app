import { describe, expect, it } from 'vitest';

import { strings } from '@/lib/strings';

import { countsOf, describeIssue, undoMessage } from './report';

/** Change 010 / T5. fn_import's codes read as the workbook's own words. */

const c = strings.import.codes;

describe('describeIssue', () => {
  it('uses sheet names and column headers, not keys', () => {
    expect(
      describeIssue({
        sheet: 'vehicles',
        row: 3,
        column: 'registration_no',
        code: 'vehicle_exists',
      }),
    ).toEqual({
      sheet: strings.import.sheets.vehicles,
      row: 3,
      column: strings.import.columns.vehicles.registration_no,
      message: c.vehicle_exists,
    });
  });

  it('puts the detail into the sentence', () => {
    const i = describeIssue({
      sheet: 'maintenance',
      row: 5,
      column: 'odometer_km',
      code: 'odometer_above_vehicle',
      detail: 1000,
    });
    expect(i.message).toBe(c.odometer_above_vehicle.replace('{detail}', '1000'));
  });

  it('has a sentence for every code fn_import can return', () => {
    const codes = [
      'required',
      'too_long',
      'not_whole_number',
      'not_number',
      'out_of_range',
      'not_date',
      'not_allowed',
      'unknown_column',
      'too_many_rows',
      'not_a_list',
      'not_a_row',
      'duplicate_in_file',
      'vehicle_exists',
      'vin_exists',
      'vehicle_not_new',
      'vehicle_not_in_file',
      'expiry_before_issue',
      'service_type_unknown',
      'downtime_end_before_start',
      'odometer_above_vehicle',
      'nothing_to_import',
      'refused_by_database',
      'part_exists_skipped',
    ];
    for (const code of codes) {
      expect(
        describeIssue({ sheet: null, row: 0, column: null, code }).message,
        code,
      ).not.toContain('Problem:');
    }
  });

  it('lists valid service types, or says there are no rules', () => {
    expect(
      describeIssue({
        sheet: 'maintenance',
        row: 2,
        column: 'service_type',
        code: 'service_type_unknown',
        detail: 'coolant, engine_oil',
      }).message,
    ).toBe(c.service_type_unknown.replace('{detail}', 'coolant, engine_oil'));
    expect(
      describeIssue({
        sheet: 'maintenance',
        row: 2,
        column: 'service_type',
        code: 'service_type_unknown',
        detail: '',
      }).message,
    ).toBe(c.service_type_no_rules);
  });

  it('names the differing fields of a skipped part by their headers', () => {
    const i = describeIssue({
      sheet: 'parts',
      row: 4,
      column: 'part_no',
      code: 'part_exists_skipped',
      detail: 'name, unit_cost',
    });
    const h = strings.import.columns.parts;
    expect(i.message).toBe(
      c.part_exists_differs.replace('{detail}', `${h.name}, ${h.unit_cost}`),
    );
    expect(
      describeIssue({
        sheet: 'parts',
        row: 4,
        column: 'part_no',
        code: 'part_exists_skipped',
        detail: '',
      }).message,
    ).toBe(c.part_exists_skipped);
  });

  it('keeps a file-level issue without a sheet', () => {
    expect(
      describeIssue({ sheet: null, row: 0, column: null, code: 'nothing_to_import' }),
    ).toEqual({
      sheet: null,
      row: 0,
      column: null,
      message: c.nothing_to_import,
    });
  });

  it('shows an unknown code rather than hiding it', () => {
    expect(
      describeIssue({ sheet: null, row: 0, column: null, code: 'brand_new' }).message,
    ).toBe(c.unknown.replace('{code}', 'brand_new'));
  });
});

describe('countsOf', () => {
  it('fills every sheet', () => {
    expect(countsOf({ parts: { new: 2, skipped: 1 } })).toEqual({
      vehicles: { new: 0, skipped: 0 },
      parts: { new: 2, skipped: 1 },
      documents: { new: 0, skipped: 0 },
      maintenance: { new: 0, skipped: 0 },
    });
  });
});

describe('undoMessage', () => {
  it('maps every refusal hint of fn_undo_import', () => {
    for (const hint of [
      'already_undone',
      'has_trips',
      'has_refuels',
      'has_issues',
      'has_later_maintenance',
      'parts_used',
      'parts_moved',
    ]) {
      expect(undoMessage(hint), hint).not.toBeNull();
    }
    expect(undoMessage(undefined)).toBeNull();
    expect(undoMessage('other')).toBeNull();
  });
});
