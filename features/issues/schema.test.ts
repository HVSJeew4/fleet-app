import { describe, expect, it } from 'vitest';

import {
  consoleIssueFromFormData,
  consoleIssueSchema,
  issueStatusFromFormData,
  issueStatusTargetSchema,
  nextIssueActions,
  parseIssueBoardFilters,
} from './schema';

/**
 * Change 006-issue-reporting / T4 (console). Spec AC-9 (console part), FR-9,
 * FR-10, FR-11, FR-12.
 *
 * Every case goes through FormData, because that is where the coercion bugs
 * live (learning L6): '' becomes 0 under z.coerce.number().
 */

const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const ISSUE = '60000000-0000-4000-8000-000000000001';

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const minimal: Record<string, string> = {
  vehicle_id: VEHICLE,
  category: 'tyres',
  severity: 'minor',
  description: 'Slow puncture, rear left',
  location_text: '',
  odometer_km: '',
  reported_at: '',
};

const parse = (overrides: Record<string, string> = {}, drop: string[] = []) => {
  const entries = { ...minimal, ...overrides };
  for (const k of drop) delete entries[k];
  return consoleIssueSchema.safeParse(consoleIssueFromFormData(fd(entries)));
};

function errorPaths(r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return r.success ? [] : (r.error?.issues ?? []).map((i) => String(i.path[0]));
}

describe('consoleIssueSchema (AC-9, FR-12)', () => {
  it('parses a minimal issue; blanks become null and reported_at defaults to now', () => {
    const before = Date.now();
    const r = parse();
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.location_text).toBeNull();
    expect(r.data.odometer_km).toBeNull();
    expect(Date.parse(r.data.reported_at)).toBeGreaterThanOrEqual(before - 1000);
  });

  it('refuses a missing vehicle', () => {
    expect(errorPaths(parse({}, ['vehicle_id']))).toContain('vehicle_id');
    expect(errorPaths(parse({ vehicle_id: '' }))).toContain('vehicle_id');
  });

  it('refuses an empty or whitespace description, and one over 1000 characters', () => {
    expect(errorPaths(parse({ description: '   ' }))).toContain('description');
    expect(errorPaths(parse({ description: 'x'.repeat(1001) }))).toContain('description');
  });

  it('trims the description', () => {
    const r = parse({ description: '  Brake light out  ' });
    expect(r.success && r.data.description).toBe('Brake light out');
  });

  it('refuses an unknown category or severity', () => {
    expect(errorPaths(parse({ category: 'wings' }))).toContain('category');
    expect(errorPaths(parse({ severity: 'catastrophic' }))).toContain('severity');
  });

  it('accepts an odometer and refuses a negative or fractional one', () => {
    const r = parse({ odometer_km: '412000' });
    expect(r.success && r.data.odometer_km).toBe(412000);
    expect(errorPaths(parse({ odometer_km: '-1' }))).toContain('odometer_km');
    expect(errorPaths(parse({ odometer_km: '1.5' }))).toContain('odometer_km');
  });

  it('refuses a location over 120 characters', () => {
    expect(errorPaths(parse({ location_text: 'x'.repeat(121) }))).toContain('location_text');
  });

  it('accepts an ISO instant or a datetime-local value, and refuses junk', () => {
    const iso = parse({ reported_at: '2026-12-14T09:30:00.000Z' });
    expect(iso.success && iso.data.reported_at).toBe('2026-12-14T09:30:00.000Z');
    const local = parse({ reported_at: '2026-12-14T09:30' });
    expect(local.success && local.data.reported_at).toBe('2026-12-14T09:30');
    expect(errorPaths(parse({ reported_at: 'yesterday' }))).toContain('reported_at');
  });

  it('never reads fields outside the form (no trip, no driver fix, no status)', () => {
    const raw = consoleIssueFromFormData(
      fd({ ...minimal, status: 'resolved', trip_id: ISSUE, fixed_by_driver: 'true' })
    );
    expect(Object.keys(raw)).not.toContain('status');
    expect(Object.keys(raw)).not.toContain('trip_id');
    expect(Object.keys(raw)).not.toContain('fixed_by_driver');
  });
});

describe('issueStatusTargetSchema (FR-11)', () => {
  const parseStatus = (entries: Record<string, string>) =>
    issueStatusTargetSchema.safeParse(issueStatusFromFormData(fd(entries)));

  it.each(['acknowledged', 'in_progress', 'resolved'])('accepts %s', (status) => {
    expect(parseStatus({ id: ISSUE, status }).success).toBe(true);
  });

  it('refuses reported as a target, and a bad id', () => {
    expect(parseStatus({ id: ISSUE, status: 'reported' }).success).toBe(false);
    expect(parseStatus({ id: 'nope', status: 'resolved' }).success).toBe(false);
  });
});

describe('nextIssueActions (FR-10)', () => {
  it('offers each forward move from an unresolved status and none once resolved', () => {
    expect(nextIssueActions('reported')).toEqual(['acknowledged', 'in_progress', 'resolved']);
    expect(nextIssueActions('acknowledged')).toEqual(['in_progress', 'resolved']);
    expect(nextIssueActions('in_progress')).toEqual(['resolved']);
    expect(nextIssueActions('resolved')).toEqual([]);
  });
});

describe('parseIssueBoardFilters (FR-9)', () => {
  it('keeps valid filters and drops invalid ones', () => {
    expect(parseIssueBoardFilters({ vehicle: VEHICLE, severity: 'major' })).toEqual({
      vehicle: VEHICLE,
      severity: 'major',
    });
    expect(parseIssueBoardFilters({ vehicle: 'abc', severity: 'awful' })).toEqual({});
    expect(parseIssueBoardFilters({ severity: ['vehicle_stopped', 'minor'] })).toEqual({
      severity: 'vehicle_stopped',
    });
  });
});
