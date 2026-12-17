import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 004-maintenance-records / T4. Spec AC-13, NFR-1.
 *
 * The same proof as 002 AC-11 and 003 AC-13: every maintenance write action,
 * called directly as a driver or the read-only Owner, is refused before it
 * reaches the database. `touched` records every table and RPC the action asks
 * for; a refused action may hold nothing but the `profiles` read that resolved
 * the session. Delete is Fleet Manager only, so an Editor is refused too.
 *
 * Positive controls show the payloads parse and reach the database, so a
 * refusal is never a validation failure in disguise.
 */

let touched: string[] = [];
let rpcCalls: { fn: string; args: unknown }[] = [];

type DbError = { code?: string; hint?: string; message?: string } | null;

const db: {
  rpcResult: { data: unknown; error: DbError };
  deleteResult: { data: unknown; error: DbError };
} = {
  rpcResult: { data: null, error: null },
  deleteResult: { data: null, error: null },
};

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    rpc: async (fn: string, args: unknown) => {
      touched.push(`rpc:${fn}`);
      rpcCalls.push({ fn, args });
      return db.rpcResult;
    },
    from: (table: string) => {
      touched.push(table);
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
        }),
        delete: () => ({
          eq: () => ({ select: async () => db.deleteResult }),
        }),
      };
    },
  }),
}));

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

class Redirected extends Error {
  constructor(readonly to: string) {
    super(`redirect:${to}`);
  }
}

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
}));

const { saveMaintenance, deleteMaintenance } = await import('./actions');
const { strings } = await import('@/lib/strings');

const RECORD_ID = '50000000-0000-4000-8000-000000000001';
const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const PART = '30000000-0000-4000-8000-000000000001';
const LINE = '40000000-0000-4000-8000-000000000001';

function asRole(role: string): void {
  session.user = { id: 'u1', email: 'someone@demo.invalid' };
  session.profile = { id: 'u1', email: 'someone@demo.invalid', role, is_active: true };
}

function form(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const record = (extra: Record<string, string> = {}) =>
  form({
    vehicle_id: VEHICLE,
    record_type: 'repair',
    category: 'brakes',
    date: '2026-12-14',
    odometer_km: '412000',
    problem: 'Brake judder',
    work_done: 'Pads replaced',
    performed_by: 'in_house',
    labour_cost: '120',
    parts_cost: '57',
    lines: JSON.stringify([{ part_id: PART, quantity: 2, unit_cost: 28.5 }]),
    ...extra,
  });

const created = () => record();
const updated = () =>
  record({
    id: RECORD_ID,
    lines: JSON.stringify([{ id: LINE, part_id: PART, quantity: 1, unit_cost: 28.5 }]),
  });
const removal = () => form({ id: RECORD_ID });

const NOTHING_BUT_PROFILES = (t: string) => t === 'profiles';

beforeEach(() => {
  touched = [];
  rpcCalls = [];
  session.user = null;
  session.profile = null;
  db.rpcResult = { data: RECORD_ID, error: null };
  db.deleteResult = { data: [{ id: RECORD_ID, vehicle_id: VEHICLE }], error: null };
});

describe.each(['driver', 'owner'])('maintenance write actions refuse a %s (AC-13)', (role) => {
  it('saveMaintenance (create)', async () => {
    asRole(role);
    const state = await saveMaintenance({}, created());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('saveMaintenance (update)', async () => {
    asRole(role);
    const state = await saveMaintenance({}, updated());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('deleteMaintenance', async () => {
    asRole(role);
    const state = await deleteMaintenance({}, removal());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });
});

describe('delete is Fleet Manager only (AC-13)', () => {
  it('refuses an editor before any write', async () => {
    asRole('editor');
    const state = await deleteMaintenance({}, removal());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('refuses a signed-out caller the same way', async () => {
    const state = await saveMaintenance({}, created());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });
});

describe('positive controls: the payloads parse and reach the database', () => {
  it('saveMaintenance as fleet manager calls fn_save_maintenance and redirects', async () => {
    asRole('fleet_manager');
    await expect(saveMaintenance({}, created())).rejects.toMatchObject({
      to: `/app/maintenance/${RECORD_ID}`,
    });

    expect(rpcCalls).toHaveLength(1);
    const { fn, args } = rpcCalls[0]!;
    expect(fn).toBe('fn_save_maintenance');
    expect(args).toEqual({
      p_record: {
        vehicle_id: VEHICLE,
        issue_id: null,
        record_type: 'repair',
        category: 'brakes',
        service_type: null,
        date: '2026-12-14',
        odometer_km: 412000,
        problem: 'Brake judder',
        work_done: 'Pads replaced',
        fault_codes: null,
        performed_by: 'in_house',
        garage_name: null,
        garage_location: null,
        labour_hours: null,
        labour_cost: 120,
        parts_cost: 57,
        downtime_start: null,
        downtime_end: null,
        notes: null,
      },
      p_lines: [{ part_id: PART, quantity: 2, unit_cost: 28.5 }],
    });
    const p = args as { p_record: Record<string, unknown> };
    expect('total_cost' in p.p_record).toBe(false);
    expect('lines' in p.p_record).toBe(false);
    expect('created_by' in p.p_record).toBe(false);
  });

  it('saveMaintenance as editor sends the record id and line ids on update', async () => {
    asRole('editor');
    await expect(saveMaintenance({}, updated())).rejects.toBeInstanceOf(Redirected);
    const args = rpcCalls[0]?.args as {
      p_record: Record<string, unknown>;
      p_lines: Record<string, unknown>[];
    };
    expect(args.p_record.id).toBe(RECORD_ID);
    expect(args.p_lines).toEqual([{ id: LINE, part_id: PART, quantity: 1, unit_cost: 28.5 }]);
  });

  it('deleteMaintenance as fleet manager deletes and redirects to the list', async () => {
    asRole('fleet_manager');
    await expect(deleteMaintenance({}, removal())).rejects.toMatchObject({
      to: '/app/maintenance',
    });
    expect(touched).toContain('maintenance_records');
  });
});

describe('database errors map to messages', () => {
  it('a validation failure never reaches the database', async () => {
    asRole('fleet_manager');
    const state = await saveMaintenance({}, record({ parts_cost: '' }));
    expect(state.fieldErrors?.parts_cost).toBeTruthy();
    expect(rpcCalls).toHaveLength(0);
  });

  it('22023 (bad key, foreign line, other vehicle issue) is a form error', async () => {
    asRole('fleet_manager');
    db.rpcResult = { data: null, error: { code: '22023', message: 'line does not belong' } };
    const state = await saveMaintenance({}, updated());
    expect(state).toEqual({ error: strings.maintenance.errors.invalidPayload });
  });

  it('42501 and P0002 from the function map to forbidden and not found', async () => {
    asRole('editor');
    db.rpcResult = { data: null, error: { code: '42501' } };
    expect(await saveMaintenance({}, updated())).toEqual({
      error: strings.maintenance.errors.forbidden,
    });
    db.rpcResult = { data: null, error: { code: 'P0002' } };
    expect(await saveMaintenance({}, updated())).toEqual({
      error: strings.maintenance.errors.notFound,
    });
  });

  it('a record linked to an issue says to edit the repair instead (FR-8)', async () => {
    asRole('fleet_manager');
    db.deleteResult = { data: null, error: { code: 'P0001', hint: 'linked_issue' } };
    const state = await deleteMaintenance({}, removal());
    expect(state).toEqual({ error: strings.maintenance.errors.linkedIssue });
  });

  it('a delete that matches no row is not found', async () => {
    asRole('fleet_manager');
    db.deleteResult = { data: [], error: null };
    const state = await deleteMaintenance({}, removal());
    expect(state).toEqual({ error: strings.maintenance.errors.notFound });
  });
});
