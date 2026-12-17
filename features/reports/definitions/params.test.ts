import { describe, expect, it } from 'vitest';

import { strings } from '@/lib/strings';

import { toCells } from '../export/to-cells';
import { reportParamsFromSearch, reportQuery } from './params';
import { REPORTS, reportFor } from './registry';
import { REPORT_SLUGS } from './types';

/** Change 009-list-reports-export / T4. Spec FR-4, FR-5, FR-10, AC-6. */

const TODAY = '2026-12-16';
const UUID = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';

describe('reportParamsFromSearch', () => {
  it('defaults to the last 12 months, and the expiry calendar to the next 90 days', () => {
    expect(reportParamsFromSearch(REPORTS.maintenance, {}, TODAY)).toEqual({
      range: { from: '2026-01-01', to: TODAY, preset: 'last_12_months' },
      filters: {},
      page: 1,
    });
    expect(reportParamsFromSearch(REPORTS.expiry, {}, TODAY).range).toEqual({
      from: TODAY,
      to: '2027-03-16',
      preset: 'next_90_days',
    });
  });

  it('keeps own filters that are valid options and drops the rest', () => {
    const p = reportParamsFromSearch(
      REPORTS.maintenance,
      { type: 'repair', category: 'spaceship', performed_by: 'external', unknown: 'x' },
      TODAY
    );
    expect(p.filters).toEqual({ type: 'repair', performed_by: 'external' });
  });

  it('accepts a uuid for a loaded list and nothing else', () => {
    expect(reportParamsFromSearch(REPORTS.trips, { driver: UUID }, TODAY).filters).toEqual({ driver: UUID });
    expect(reportParamsFromSearch(REPORTS.trips, { driver: 'Mario' }, TODAY).filters).toEqual({});
  });

  it('offers only the breakdown severities on the breakdown log', () => {
    expect(reportParamsFromSearch(REPORTS.breakdowns, { severity: 'minor' }, TODAY).filters).toEqual({});
    expect(reportParamsFromSearch(REPORTS.breakdowns, { severity: 'vehicle_stopped' }, TODAY).filters).toEqual({
      severity: 'vehicle_stopped',
    });
  });

  it.each([
    ['0', 1],
    ['-3', 1],
    ['2.5', 1],
    ['abc', 1],
    ['4', 4],
    ['99999', 1000],
  ])('clamps page %j to %d', (page, expected) => {
    expect(reportParamsFromSearch(REPORTS.fuel, { page }, TODAY).page).toBe(expected);
  });
});

describe('reportQuery', () => {
  it('writes the range, own filters and a page above 1', () => {
    const p = reportParamsFromSearch(REPORTS.maintenance, { type: 'repair', page: '3' }, TODAY);
    expect(reportQuery(p)).toBe('from=2026-01-01&to=2026-12-16&type=repair&page=3');
    expect(reportQuery(p, 1)).toBe('from=2026-01-01&to=2026-12-16&type=repair');
  });
});

describe('registry', () => {
  it('has a definition for every slug and nothing else', () => {
    for (const slug of REPORT_SLUGS) expect(reportFor(slug)?.slug).toBe(slug);
    expect(reportFor('vehicles')).toBeNull();
    expect(reportFor('__proto__')).toBeNull();
  });

  it('puts every total under a column that exists', () => {
    for (const def of Object.values(REPORTS)) {
      for (const t of def.totals) expect(def.columns.map((c) => c.key)).toContain(t.column);
    }
  });
});

describe('toCells', () => {
  it('writes the header, labels for enums, numbers as numbers and a totals row', () => {
    const cells = toCells(REPORTS.maintenance, [
      {
        id: 'r1',
        vehicle_id: 'v1',
        date: '2026-03-01',
        registration_no: 'DEMO-001',
        record_type: 'repair',
        category: 'brakes',
        performed_by: 'external',
        labour_cost: 100,
        parts_cost: '50.5',
        total_cost: 150.5,
        downtime_days: null,
        total_labour_cost: 400,
        total_parts_cost: 130,
        total_total_cost: 530,
        total_downtime_days: 1.5,
      },
    ]);
    expect(cells[0]?.[0]).toEqual({ t: 's', v: 'Date' });
    const row = cells[1] ?? [];
    expect(row[0]).toEqual({ t: 'd', v: '2026-03-01' });
    expect(row[2]).toEqual({ t: 's', v: 'Repair' });
    expect(row[7]).toEqual({ t: 's', v: 'External garage' });
    expect(row[10]).toEqual({ t: 'n', v: 50.5 });
    expect(row[12]).toBeNull();
    const total = cells[2] ?? [];
    expect(total[0]).toEqual({ t: 's', v: 'Total' });
    expect(total[11]).toEqual({ t: 'n', v: 530 });
    expect(total[12]).toEqual({ t: 'n', v: 1.5 });
  });

  it('writes a service type as its label, and an expiry item by its kind (change 010, AC-11)', () => {
    const maint = toCells(REPORTS.maintenance, [{ record_type: 'service', service_type: 'engine_oil' }]);
    const col = REPORTS.maintenance.columns.findIndex((c) => c.key === 'service_type');
    expect(maint[1]?.[col]).toEqual({ t: 's', v: 'Engine oil' });

    const item = REPORTS.expiry.columns.findIndex((c) => c.key === 'item');
    const expiry = toCells(REPORTS.expiry, [
      { kind: 'service', item: 'annual_service' },
      { kind: 'document', item: 'insurance' },
    ]);
    expect(expiry[1]?.[item]).toEqual({ t: 's', v: 'Annual service' });
    expect(expiry[2]?.[item]).toEqual({ t: 's', v: strings.documents.docType.insurance });
  });

  it('writes no totals row for a report without totals, and Yes/No for booleans', () => {
    expect(toCells(REPORTS.expiry, [])).toHaveLength(1);
    const cells = toCells(REPORTS.breakdowns, [{ fixed_by_driver: true }]);
    expect(cells[1]?.[9]).toEqual({ t: 's', v: 'Yes' });
  });
});
