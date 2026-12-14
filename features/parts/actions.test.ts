import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 003-parts-stock-ledger / T6. Spec AC-13, NFR-1.
 *
 * The same proof as change 002's AC-11: every parts write action, called
 * directly as a driver (or the read-only Owner), is refused before it reaches
 * the database. `touched` records every table and RPC the action asks for; a
 * refused action may hold nothing but the `profiles` read that resolved the
 * session.
 *
 * A positive control per action shows the payloads actually parse, so a
 * refusal is never just a validation failure in disguise.
 */

let touched: string[] = [];

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    rpc: async (fn: string) => {
      touched.push(`rpc:${fn}`);
      return { data: -2, error: null };
    },
    from: (table: string) => {
      touched.push(table);
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
        }),
        insert: () =>
          Object.assign(Promise.resolve({ error: null }), {
            select: () => ({ maybeSingle: async () => ({ data: { id: 'p1' }, error: null }) }),
          }),
        update: () => ({
          eq: () => ({
            select: () => ({ maybeSingle: async () => ({ data: { id: 'p1' }, error: null }) }),
          }),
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

const { createPart, updatePart, stockIn, stocktake } = await import('./actions');

const PART_ID = '30000000-0000-4000-8000-000000000001';

function asRole(role: string): void {
  session.user = { id: 'u1', email: 'someone@demo.invalid' };
  session.profile = { id: 'u1', email: 'someone@demo.invalid', role, is_active: true };
}

function form(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const part = () =>
  form({
    id: PART_ID,
    name: 'Oil filter',
    part_no: 'OF-AC13',
    category: 'engine',
    unit: 'pcs',
    unit_cost: '28.50',
    min_stock: '5',
    opening_stock: '10',
  });

const receipt = () =>
  form({ part_id: PART_ID, date: '2026-12-14', quantity: '3', unit_cost: '24', supplier: 'X' });

const count = () => form({ part_id: PART_ID, counted: '6', expected: '8', reason: 'Monthly' });

const NOTHING_BUT_PROFILES = (t: string) => t === 'profiles';

beforeEach(() => {
  touched = [];
  session.user = null;
  session.profile = null;
});

describe.each(['driver', 'owner'])('parts write actions refuse a %s (AC-13)', (role) => {
  it('createPart', async () => {
    asRole(role);
    const state = await createPart({}, part());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('updatePart', async () => {
    asRole(role);
    const state = await updatePart({}, part());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('stockIn', async () => {
    asRole(role);
    const state = await stockIn({}, receipt());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });

  it('stocktake', async () => {
    asRole(role);
    const state = await stocktake({}, count());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });
});

describe('a signed-out caller is refused the same way', () => {
  it('stocktake', async () => {
    const state = await stocktake({}, count());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
  });
});

describe('positive controls: the payloads parse and reach the database', () => {
  it('createPart as fleet manager writes parts and redirects', async () => {
    asRole('fleet_manager');
    await expect(createPart({}, part())).rejects.toBeInstanceOf(Redirected);
    expect(touched).toContain('parts');
  });

  it('updatePart as editor writes parts and redirects', async () => {
    asRole('editor');
    await expect(updatePart({}, part())).rejects.toBeInstanceOf(Redirected);
    expect(touched).toContain('parts');
  });

  it('stockIn as editor writes a movement', async () => {
    asRole('editor');
    const state = await stockIn({}, receipt());
    expect(state).toEqual({ ok: true });
    expect(touched).toContain('stock_movements');
  });

  it('stocktake as fleet manager calls fn_stocktake and reports the delta', async () => {
    asRole('fleet_manager');
    const state = await stocktake({}, count());
    expect(state).toEqual({ ok: true, delta: -2 });
    expect(touched).toContain('rpc:fn_stocktake');
  });
});
