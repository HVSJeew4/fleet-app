import { describe, expect, it } from 'vitest';

import { strings } from '@/lib/strings';

import { REPORTS } from '../definitions/registry';
import type { ReportColumn } from '../definitions/types';
import { formatCell } from './report-table';

/** Change 010-excel-import-demo-polish / T6. Spec FR-16, AC-11. Design D7. */

const column = (def: (typeof REPORTS)[keyof typeof REPORTS], key: string): ReportColumn => {
  const c = def.columns.find((x) => x.key === key);
  if (c === undefined) throw new Error(`no column ${key}`);
  return c;
};

describe('formatCell for service types', () => {
  it('shows the maintenance report service type as its label', () => {
    const c = column(REPORTS.maintenance, 'service_type');
    expect(c.kind).toBe('service_type');
    expect(formatCell(c, 'engine_oil')).toBe('Engine oil');
    expect(formatCell(c, null)).toBe('—');
    expect(formatCell(c, '')).toBe('—');
  });

  it('shows an expiry service item as its label and a document item as its doc type label', () => {
    const c = column(REPORTS.expiry, 'item');
    expect(formatCell(c, 'annual_service')).toBe('Annual service');
    expect(formatCell(c, 'road_tax')).toBe(strings.documents.docType.road_tax);
  });
});
