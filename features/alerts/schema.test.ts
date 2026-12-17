import { describe, expect, it } from 'vitest';

import { ackIdsFromFormData, ackIdsSchema, parseAlertFilters } from './schema';

const ID = '3f1c2b9a-1d2e-4f5a-8b6c-7d8e9f0a1b2c';

describe('parseAlertFilters (AC-11)', () => {
  it('defaults to unacknowledged', () => {
    expect(parseAlertFilters({})).toEqual({ ack: 'open', page: 1 });
  });

  it('keeps valid filters', () => {
    expect(
      parseAlertFilters({ type: 'service_due', level: 'overdue', vehicle: ID, ack: 'all', page: '3' })
    ).toEqual({ type: 'service_due', level: 'overdue', vehicle: ID, ack: 'all', page: 3 });
  });

  it('drops invalid values instead of throwing', () => {
    expect(
      parseAlertFilters({ type: 'nope', level: 'ok', vehicle: 'x', ack: 'some', page: '0' })
    ).toEqual({ ack: 'open', page: 1 });
  });

  it('takes the first of repeated params', () => {
    expect(parseAlertFilters({ level: ['due', 'overdue'] }).level).toBe('due');
  });
});

describe('ackIdsSchema', () => {
  it('reads every ids entry from a form', () => {
    const fd = new FormData();
    fd.append('ids', ID);
    fd.append('ids', ID.replace('3f', '4f'));
    expect(ackIdsSchema.safeParse(ackIdsFromFormData(fd)).success).toBe(true);
  });

  it('refuses an empty selection and a non-uuid', () => {
    expect(ackIdsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(ackIdsSchema.safeParse({ ids: ['1'] }).success).toBe(false);
  });
});
