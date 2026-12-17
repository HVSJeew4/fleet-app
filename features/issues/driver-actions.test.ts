import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 006-issue-reporting / T4. Spec AC-10 (reportIssue part), FR-5, EC-3.
 *
 * The Supabase client is a recorder, as in features/trips/actions.test.ts:
 * every upsert and read is logged with its arguments, and each step's result
 * is set per test. `profiles` reads resolve the session.
 */

type DbError = { code?: string; message?: string } | null;
type Result = { data: unknown; error: DbError };

interface Call {
  table: string;
  op: 'upsert' | 'select';
  values?: unknown;
  options?: unknown;
  filters: [string, unknown][];
  columns?: string;
}

let calls: Call[] = [];

const db: { issuesUpsert: Result; tripRead: Result } = {
  issuesUpsert: { data: null, error: null },
  tripRead: { data: null, error: null },
};

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

const revalidated: string[] = [];

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    from: (table: string) => ({
      upsert: async (values: unknown, options: unknown) => {
        calls.push({ table, op: 'upsert', values, options, filters: [] });
        return db.issuesUpsert;
      },
      select: (columns: string) => {
        const call: Call = { table, op: 'select', columns, filters: [] };
        if (table !== 'profiles') calls.push(call);
        const chain = {
          eq: (col: string, v: unknown) => {
            call.filters.push([col, v]);
            return chain;
          },
          maybeSingle: async () =>
            table === 'profiles' ? { data: session.profile, error: null } : db.tripRead,
        };
        return chain;
      },
    }),
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (path: string) => {
    revalidated.push(path);
  },
}));
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('driver actions never redirect');
  },
}));

const { reportIssue } = await import('./driver-actions');

const DRIVER = '00000000-0000-4000-8000-0000000000d1';
const OTHER_DRIVER = '00000000-0000-4000-8000-0000000000d2';
const TRIP = '60000000-0000-4000-8000-000000000001';
const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const OTHER_VEHICLE = '10000000-0000-4000-8000-00000000a999';
const ISSUE = '80000000-0000-4000-8000-000000000001';

function asRole(role: string): void {
  session.user = { id: DRIVER, email: 'driver@demo.invalid' };
  session.profile = { id: DRIVER, email: 'driver@demo.invalid', role, is_active: true };
}

const report = (extra: Record<string, unknown> = {}) => ({
  id: ISSUE,
  trip_id: TRIP,
  reported_at: '2026-12-15T11:00:00.000Z',
  category: 'tyres',
  severity: 'minor',
  description: 'Slow puncture, rear left',
  fixed_by_driver: false,
  ...extra,
});

beforeEach(() => {
  calls = [];
  revalidated.length = 0;
  session.user = null;
  session.profile = null;
  db.issuesUpsert = { data: null, error: null };
  db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'open' }, error: null };
});

describe('reportIssue: who and what', () => {
  it.each(['owner', 'fleet_manager', 'editor'])('a %s → forbidden, nothing read or written (AC-10)', async (role) => {
    asRole(role);
    expect(await reportIssue(report())).toEqual({ ok: false, code: 'forbidden' });
    expect(calls).toEqual([]);
  });

  it('no session → forbidden', async () => {
    expect(await reportIssue(report())).toEqual({ ok: false, code: 'forbidden' });
    expect(calls).toEqual([]);
  });

  it('an invalid payload → invalid with field errors, nothing written', async () => {
    asRole('driver');
    const r = await reportIssue(report({ severity: 'major', fixed_by_driver: true, description: ' ' }));
    expect(r).toMatchObject({ ok: false, code: 'invalid' });
    expect(r.ok === false && r.fieldErrors).toMatchObject({
      description: expect.any(String),
    });
    expect(calls).toEqual([]);
  });

  it('a fix on a major issue → invalid on fixed_by_driver', async () => {
    asRole('driver');
    const r = await reportIssue(report({ severity: 'major', fixed_by_driver: true }));
    expect(r.ok === false && r.fieldErrors).toHaveProperty('fixed_by_driver');
    expect(calls).toEqual([]);
  });
});

describe('reportIssue: the write', () => {
  it('takes vehicle_id from the trip read and reported_by from the session (AC-10)', async () => {
    asRole('driver');

    const r = await reportIssue(
      report({ vehicle_id: OTHER_VEHICLE, reported_by: OTHER_DRIVER, status: 'resolved' })
    );
    expect(r).toEqual({ ok: true });

    const read = calls[0];
    expect(read).toMatchObject({ table: 'trips', op: 'select', columns: 'id, vehicle_id, status' });
    expect(read?.filters).toEqual([['id', TRIP]]);

    const write = calls[1];
    expect(write).toMatchObject({ table: 'issues', op: 'upsert' });
    expect(write?.values).toEqual({
      id: ISSUE,
      trip_id: TRIP,
      vehicle_id: VEHICLE,
      reported_by: DRIVER,
      reported_at: '2026-12-15T11:00:00.000Z',
      category: 'tyres',
      severity: 'minor',
      description: 'Slow puncture, rear left',
      location_text: null,
      odometer_km: null,
      fixed_by_driver: false,
      driver_fix_notes: null,
      driver_cost: null,
    });
    expect(revalidated).toEqual(['/driver']);
  });

  it('upserts ignoring duplicates on the client id (AC-10, EC-3)', async () => {
    asRole('driver');
    await reportIssue(report());
    expect(calls[1]?.options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
  });

  it('writes the driver fix, its notes and cost on a minor issue', async () => {
    asRole('driver');
    await reportIssue(
      report({
        fixed_by_driver: true,
        driver_fix_notes: 'Changed the wheel',
        driver_cost: 25,
        location_text: 'A1 Fiorenzuola',
        odometer_km: 412300,
      })
    );
    expect(calls[1]?.values).toMatchObject({
      fixed_by_driver: true,
      driver_fix_notes: 'Changed the wheel',
      driver_cost: 25,
      location_text: 'A1 Fiorenzuola',
      odometer_km: 412300,
    });
  });

  it('drops fix notes and cost when the driver did not fix it', async () => {
    asRole('driver');
    await reportIssue(report({ driver_fix_notes: 'stray', driver_cost: 10 }));
    expect(calls[1]?.values).toMatchObject({ driver_fix_notes: null, driver_cost: null });
  });

  it("a missing trip (gone, or someone else's) → tripClosed, no write", async () => {
    asRole('driver');
    db.tripRead = { data: null, error: null };
    expect(await reportIssue(report())).toEqual({ ok: false, code: 'tripClosed' });
    expect(calls.some((c) => c.table === 'issues')).toBe(false);
  });

  it('a closed trip is left to the database: a replay is accepted (EC-3)', async () => {
    asRole('driver');
    db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'closed' }, error: null };
    expect(await reportIssue(report())).toEqual({ ok: true });
    expect(calls.some((c) => c.table === 'issues')).toBe(true);
  });

  it('a closed trip with a new report: the database refuses (42501) → tripClosed', async () => {
    asRole('driver');
    db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'closed' }, error: null };
    db.issuesUpsert = { data: null, error: { code: '42501' } };
    expect(await reportIssue(report())).toEqual({ ok: false, code: 'tripClosed' });
  });

  it('a failed trip read → unexpected, no write', async () => {
    asRole('driver');
    db.tripRead = { data: null, error: { code: '08006' } };
    expect(await reportIssue(report())).toEqual({ ok: false, code: 'unexpected' });
    expect(calls.some((c) => c.table === 'issues')).toBe(false);
  });

  it.each([
    ['42501', 'tripClosed'],
    ['22023', 'invalid'],
    ['23514', 'unexpected'],
  ])('maps an issue write error %s → %s', async (code, expected) => {
    asRole('driver');
    db.issuesUpsert = { data: null, error: { code } };
    expect(await reportIssue(report())).toEqual({ ok: false, code: expected });
    expect(revalidated).toEqual([]);
  });
});
