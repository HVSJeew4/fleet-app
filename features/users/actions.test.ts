import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 010 / T9. Spec FR-17, FR-18.
 *
 * Editors and drivers are refused before the database; a denied update (RLS
 * matches no row) is reported as refused, never as saved; the database's
 * hints come back as sentences.
 */

let touched: string[] = [];
let calls: { kind: string; args: unknown }[] = [];
type DbError = { code?: string; hint?: string; message?: string } | null;
const db: {
  update: { data: unknown; error: DbError };
  rpc: { data: unknown; error: DbError };
} = {
  update: { data: [], error: null },
  rpc: { data: null, error: null },
};
const session: { user: { id: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    rpc: async (fn: string, args: unknown) => {
      touched.push(`rpc:${fn}`);
      calls.push({ kind: fn, args });
      return db.rpc;
    },
    from: (table: string) => {
      touched.push(table);
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
        }),
        update: (values: unknown) => ({
          eq: (_c: string, id: string) => ({
            select: async () => {
              calls.push({ kind: 'update', args: { values, id } });
              return db.update;
            },
          }),
        }),
      };
    },
  }),
}));

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { updateRole, setActive, addPerson } = await import('./actions');
const { assignableRoles, mayManage } = await import('./schema');
const { strings } = await import('@/lib/strings');

const ID = '70000000-0000-4000-8000-000000000001';

function asRole(role: string) {
  session.user = { id: 'u1' };
  session.profile = { id: 'u1', email: 'x@demo.invalid', role, is_active: true };
}

function form(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

beforeEach(() => {
  touched = [];
  calls = [];
  db.update = { data: [{ id: ID }], error: null };
  db.rpc = { data: ID, error: null };
});

describe('role helpers', () => {
  it('an Owner hands out any role, a Fleet Manager any but Owner', () => {
    expect(assignableRoles('owner')).toEqual([
      'owner',
      'fleet_manager',
      'editor',
      'driver',
    ]);
    expect(assignableRoles('fleet_manager')).toEqual([
      'fleet_manager',
      'editor',
      'driver',
    ]);
    expect(assignableRoles('editor')).toEqual([]);
  });

  it('nobody manages their own row; a Fleet Manager never an Owner row', () => {
    expect(mayManage({ id: 'a', role: 'owner' }, { id: 'a', role: 'owner' })).toBe(false);
    expect(mayManage({ id: 'a', role: 'owner' }, { id: 'b', role: 'owner' })).toBe(true);
    expect(
      mayManage({ id: 'a', role: 'fleet_manager' }, { id: 'b', role: 'owner' }),
    ).toBe(false);
    expect(
      mayManage({ id: 'a', role: 'fleet_manager' }, { id: 'b', role: 'driver' }),
    ).toBe(true);
    expect(mayManage({ id: 'a', role: 'editor' }, { id: 'b', role: 'driver' })).toBe(
      false,
    );
  });
});

describe('users actions', () => {
  for (const role of ['editor', 'driver']) {
    it(`refuses the ${role} before the database`, async () => {
      asRole(role);
      const refused = { error: strings.errors.notPermitted };
      expect(await updateRole({}, form({ id: ID, role: 'driver' }))).toEqual(refused);
      expect(await setActive({}, form({ id: ID, is_active: 'false' }))).toEqual(refused);
      expect(
        await addPerson({}, form({ email: 'a@b.it', full_name: 'A', role: 'driver' })),
      ).toEqual(refused);
      expect(touched.filter((t) => t !== 'profiles')).toEqual([]);
      expect(calls).toEqual([]);
    });
  }

  it('changes a role as the Fleet Manager', async () => {
    asRole('fleet_manager');
    expect(await updateRole({}, form({ id: ID, role: 'editor' }))).toEqual({
      ok: true,
      message: strings.users.saved,
    });
    expect(calls).toEqual([
      { kind: 'update', args: { values: { role: 'editor' }, id: ID } },
    ]);
  });

  it('reports a write that matched no row as refused', async () => {
    asRole('fleet_manager');
    db.update = { data: [], error: null };
    expect(await setActive({}, form({ id: ID, is_active: 'false' }))).toEqual({
      error: strings.errors.notPermitted,
    });
  });

  it('turns the guard hints into sentences', async () => {
    asRole('owner');
    db.update = { data: null, error: { code: 'P0001', hint: 'last_owner' } };
    expect(await setActive({}, form({ id: ID, is_active: 'false' }))).toEqual({
      error: strings.users.errors.last_owner,
    });
    db.update = { data: null, error: { code: '42501', hint: 'own_change' } };
    expect(await updateRole({}, form({ id: ID, role: 'driver' }))).toEqual({
      error: strings.users.errors.own_change,
    });
  });

  it('refuses a role that does not exist', async () => {
    asRole('owner');
    expect(await updateRole({}, form({ id: ID, role: 'admin' }))).toEqual({
      error: strings.users.validation.role,
    });
    expect(calls).toEqual([]);
  });

  it('adds a person through fn_add_profile', async () => {
    asRole('fleet_manager');
    const r = await addPerson(
      {},
      form({
        email: ' New@Fleet.it ',
        full_name: ' Anna Rossi ',
        role: 'driver',
        phone: '',
      }),
    );
    expect(r).toEqual({
      ok: true,
      message: strings.users.add.done.replace('{name}', 'Anna Rossi'),
    });
    expect(calls).toEqual([
      {
        kind: 'fn_add_profile',
        args: {
          p_email: 'New@Fleet.it',
          p_full_name: 'Anna Rossi',
          p_role: 'driver',
          p_phone: undefined,
        },
      },
    ]);
  });

  it('shows field errors without calling the database', async () => {
    asRole('fleet_manager');
    const r = await addPerson(
      {},
      form({ email: 'not-an-email', full_name: '', role: 'driver' }),
    );
    expect(r.fieldErrors).toEqual({
      email: strings.users.validation.email,
      full_name: strings.users.validation.fullName,
    });
    expect(calls).toEqual([]);
  });

  it('explains a missing login', async () => {
    asRole('owner');
    db.rpc = { data: null, error: { code: 'P0001', hint: 'no_login' } };
    expect(
      await addPerson({}, form({ email: 'a@b.it', full_name: 'A', role: 'driver' })),
    ).toEqual({ error: strings.users.errors.no_login });
  });
});
