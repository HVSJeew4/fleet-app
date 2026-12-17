import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 005-driver-trips-offline / T4. Spec AC-10, FR-6, FR-7, FR-8.
 * Design D5 (idempotency) and D6 (error mapping).
 *
 * The Supabase client is a recorder: every upsert, update and read is logged
 * with its arguments, and each step's result is set per test. `profiles`
 * reads resolve the session, as in the 002–004 action tests.
 */

type DbError = { code?: string; message?: string } | null;
type Result = { data: unknown; error: DbError };

interface Call {
  table: string;
  op: 'upsert' | 'update' | 'select';
  values?: unknown;
  options?: unknown;
  filters: [string, unknown][];
  columns?: string;
}

let calls: Call[] = [];

const db: {
  tripsUpsert: Result;
  checksUpsert: Result;
  refuelsUpsert: Result;
  tripsUpdate: Result;
  tripRead: Result;
} = {
  tripsUpsert: { data: null, error: null },
  checksUpsert: { data: null, error: null },
  refuelsUpsert: { data: null, error: null },
  tripsUpdate: { data: [], error: null },
  tripRead: { data: null, error: null },
};

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

function upsertResult(table: string): Result {
  if (table === 'trips') return db.tripsUpsert;
  if (table === 'trip_checks') return db.checksUpsert;
  return db.refuelsUpsert;
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    from: (table: string) => ({
      upsert: async (values: unknown, options: unknown) => {
        calls.push({ table, op: 'upsert', values, options, filters: [] });
        return upsertResult(table);
      },
      update: (values: unknown) => {
        const call: Call = { table, op: 'update', values, filters: [] };
        calls.push(call);
        const chain = {
          eq: (col: string, v: unknown) => {
            call.filters.push([col, v]);
            return chain;
          },
          select: async (columns: string) => {
            call.columns = columns;
            return db.tripsUpdate;
          },
        };
        return chain;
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

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('driver actions never redirect');
  },
}));

const { startTrip, endTrip } = await import('./actions');
const { logRefuel } = await import('@/features/refuels/actions');
const { CHECK_ITEMS } = await import('./schema');

const DRIVER = '00000000-0000-4000-8000-0000000000d1';
const TRIP = '60000000-0000-4000-8000-000000000001';
const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const OTHER_VEHICLE = '10000000-0000-4000-8000-00000000a999';
const REFUEL = '70000000-0000-4000-8000-000000000001';

function asRole(role: string): void {
  session.user = { id: DRIVER, email: 'driver@demo.invalid' };
  session.profile = { id: DRIVER, email: 'driver@demo.invalid', role, is_active: true };
}

const start = (extra: Record<string, unknown> = {}) => ({
  id: TRIP,
  vehicle_id: VEHICLE,
  start_at: '2026-12-15T07:30:00.000Z',
  start_odometer_km: 412000,
  start_fuel_level: 300,
  tank_capacity_l: 400,
  checks: CHECK_ITEMS.map((item) =>
    item === 'brakes' ? { item, result: 'not_ok', comment: 'Pulls left' } : { item, result: 'ok' }
  ),
  ...extra,
});

const refuel = (extra: Record<string, unknown> = {}) => ({
  id: REFUEL,
  trip_id: TRIP,
  at: '2026-12-15T10:00:00.000Z',
  odometer_km: 412200,
  litres: 200,
  ...extra,
});

const end = (extra: Record<string, unknown> = {}) => ({
  trip_id: TRIP,
  end_at: '2026-12-15T18:00:00.000Z',
  end_odometer_km: 412450,
  end_fuel_level: 100,
  ...extra,
});

beforeEach(() => {
  calls = [];
  session.user = null;
  session.profile = null;
  db.tripsUpsert = { data: null, error: null };
  db.checksUpsert = { data: null, error: null };
  db.refuelsUpsert = { data: null, error: null };
  db.tripsUpdate = { data: [{ id: TRIP }], error: null };
  db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'open' }, error: null };
});

describe.each(['owner', 'fleet_manager', 'editor'])('a %s is refused before any write (AC-10)', (role) => {
  it.each([
    ['startTrip', () => startTrip(start())],
    ['logRefuel', () => logRefuel(refuel())],
    ['endTrip', () => endTrip(end())],
  ])('%s → forbidden', async (_name, call) => {
    asRole(role);
    expect(await call()).toEqual({ ok: false, code: 'forbidden' });
    expect(calls).toEqual([]);
  });
});

describe('no session', () => {
  it('is forbidden (EC-5: the outbox shows "sign in again")', async () => {
    expect(await startTrip(start())).toEqual({ ok: false, code: 'forbidden' });
    expect(calls).toEqual([]);
  });
});

describe('invalid payloads return field errors and write nothing (AC-10)', () => {
  it('startTrip', async () => {
    asRole('driver');
    const r = await startTrip(start({ start_fuel_level: 500 }));
    expect(r).toMatchObject({ ok: false, code: 'invalid' });
    if (!r.ok) expect(r.fieldErrors).toHaveProperty('start_fuel_level');
    expect(calls).toEqual([]);
  });

  it('logRefuel', async () => {
    asRole('driver');
    const r = await logRefuel(refuel({ litres: 0 }));
    expect(r).toMatchObject({ ok: false, code: 'invalid' });
    if (!r.ok) expect(r.fieldErrors).toHaveProperty('litres');
    expect(calls).toEqual([]);
  });

  it('endTrip', async () => {
    asRole('driver');
    const r = await endTrip({ trip_id: 'not-a-uuid' });
    expect(r).toMatchObject({ ok: false, code: 'invalid' });
    if (!r.ok) expect(r.fieldErrors).toHaveProperty('trip_id');
    expect(calls).toEqual([]);
  });

  it('a non-object payload', async () => {
    asRole('driver');
    expect(await startTrip('nonsense')).toMatchObject({ ok: false, code: 'invalid' });
  });
});

describe('startTrip', () => {
  it('upserts the trip ignoring duplicates on id, with the session driver (AC-10)', async () => {
    asRole('driver');
    expect(await startTrip(start({ driver_id: OTHER_VEHICLE }))).toEqual({ ok: true });

    const trip = calls.find((c) => c.table === 'trips');
    expect(trip?.op).toBe('upsert');
    expect(trip?.options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
    expect(trip?.values).toEqual({
      id: TRIP,
      vehicle_id: VEHICLE,
      driver_id: DRIVER,
      start_at: '2026-12-15T07:30:00.000Z',
      start_odometer_km: 412000,
      start_fuel_level: 300,
    });
  });

  it('then upserts all five checks ignoring duplicates on (trip_id, item)', async () => {
    asRole('driver');
    await startTrip(start());

    expect(calls.map((c) => c.table)).toEqual(['trips', 'trip_checks']);
    const checks = calls[1];
    expect(checks?.options).toEqual({ onConflict: 'trip_id,item', ignoreDuplicates: true });
    expect(checks?.values).toHaveLength(5);
    expect(checks?.values).toContainEqual({
      trip_id: TRIP,
      item: 'brakes',
      result: 'not_ok',
      comment: 'Pulls left',
    });
    expect(checks?.values).toContainEqual({ trip_id: TRIP, item: 'oil', result: 'ok', comment: null });
  });

  it.each([
    ['23505', 'tripAlreadyOpen'],
    ['42501', 'vehicleUnavailable'],
    ['P0001', 'unexpected'],
  ])('maps a trip error %s → %s, and writes no checks', async (code, expected) => {
    asRole('driver');
    db.tripsUpsert = { data: null, error: { code } };
    expect(await startTrip(start())).toEqual({ ok: false, code: expected });
    expect(calls.map((c) => c.table)).toEqual(['trips']);
  });

  it('maps a checks refusal (trip no longer open) to tripClosed', async () => {
    asRole('driver');
    db.checksUpsert = { data: null, error: { code: '42501' } };
    expect(await startTrip(start())).toEqual({ ok: false, code: 'tripClosed' });
  });
});

describe('logRefuel', () => {
  it('takes vehicle_id from the trip read, not from the payload (AC-10)', async () => {
    asRole('driver');
    db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'open' }, error: null };

    expect(await logRefuel(refuel({ vehicle_id: OTHER_VEHICLE }))).toEqual({ ok: true });

    const read = calls[0];
    expect(read).toMatchObject({ table: 'trips', op: 'select' });
    expect(read?.filters).toEqual([['id', TRIP]]);

    const write = calls[1];
    expect(write).toMatchObject({ table: 'refuels', op: 'upsert' });
    expect(write?.options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
    expect(write?.values).toEqual({
      id: REFUEL,
      trip_id: TRIP,
      vehicle_id: VEHICLE,
      at: '2026-12-15T10:00:00.000Z',
      odometer_km: 412200,
      litres: 200,
      cost: null,
      location_text: null,
    });
  });

  it('a missing trip (gone, or someone else\'s) → tripClosed, no write', async () => {
    asRole('driver');
    db.tripRead = { data: null, error: null };
    expect(await logRefuel(refuel())).toEqual({ ok: false, code: 'tripClosed' });
    expect(calls.some((c) => c.table === 'refuels')).toBe(false);
  });

  it('a closed trip → tripClosed, no write', async () => {
    asRole('driver');
    db.tripRead = { data: { id: TRIP, vehicle_id: VEHICLE, status: 'closed' }, error: null };
    expect(await logRefuel(refuel())).toEqual({ ok: false, code: 'tripClosed' });
    expect(calls.some((c) => c.table === 'refuels')).toBe(false);
  });

  it.each([
    ['42501', 'tripClosed'],
    ['23514', 'unexpected'],
  ])('maps a refuel write error %s → %s', async (code, expected) => {
    asRole('driver');
    db.refuelsUpsert = { data: null, error: { code } };
    expect(await logRefuel(refuel())).toEqual({ ok: false, code: expected });
  });
});

describe('endTrip', () => {
  it('closes the trip only where it is still open', async () => {
    asRole('driver');
    expect(await endTrip(end({ remarks: 'Fine' }))).toEqual({ ok: true });

    const update = calls[0];
    expect(update).toMatchObject({ table: 'trips', op: 'update', columns: 'id' });
    expect(update?.filters).toEqual([
      ['id', TRIP],
      ['status', 'open'],
    ]);
    expect(update?.values).toEqual({
      end_at: '2026-12-15T18:00:00.000Z',
      end_odometer_km: 412450,
      end_fuel_level: 100,
      remarks: 'Fine',
      status: 'closed',
    });
    expect(calls).toHaveLength(1);
  });

  it('0 rows updated on the driver\'s own closed trip → ok (replay, AC-10, EC-4)', async () => {
    asRole('driver');
    db.tripsUpdate = { data: [], error: null };
    db.tripRead = { data: { status: 'closed' }, error: null };
    expect(await endTrip(end())).toEqual({ ok: true });
    expect(calls[1]).toMatchObject({ table: 'trips', op: 'select', filters: [['id', TRIP]] });
  });

  it('0 rows updated and no visible trip → notFound', async () => {
    asRole('driver');
    db.tripsUpdate = { data: [], error: null };
    db.tripRead = { data: null, error: null };
    expect(await endTrip(end())).toEqual({ ok: false, code: 'notFound' });
  });

  it('an update error → unexpected', async () => {
    asRole('driver');
    db.tripsUpdate = { data: null, error: { code: 'XX000' } };
    expect(await endTrip(end())).toEqual({ ok: false, code: 'unexpected' });
  });
});
