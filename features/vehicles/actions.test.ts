import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Spec AC-11, FR-11, FR-12, FR-26. Verification remediation.
 *
 * AC-11 asks that "a driver session invoking the vehicle create, edit and
 * deactivate server actions directly is refused each time". Until this file
 * nothing invoked the actions. `lib/auth.test.ts` proves `authorizeRole`
 * refuses a driver, and reading `actions.ts` shows each action opens with it
 * -- but "the guard works" and "every action is behind the guard" are two
 * claims, and only the first had a test. A fourth action added later without
 * the guard would have broken AC-11 with the whole suite still green.
 *
 * Playwright cannot cover this. A browser only invokes a server action from a
 * page that rendered it, and a driver is redirected away from that page, so
 * the redirect is the only half a browser can demonstrate -- and the redirect
 * is not the boundary. A server action is a public POST endpoint
 * (ARCHITECTURE 6.4).
 *
 * The assertion is deliberately not just "it was refused". It is that the
 * database was never reached: `touched` records every table the action asks
 * for, and a refused action must leave it holding nothing but the `profiles`
 * read that resolved the session. A guard that refused *after* writing would
 * satisfy "returns an error" and still be the bug AC-11 exists to prevent.
 */

/** Every table the action layer asked for, in order, since the last reset. */
let touched: string[] = [];

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

/**
 * One fake client for both callers. `getSessionUser` reads `profiles`; the
 * write reads `vehicles`. Recording the table name is what lets the tests
 * below tell the session lookup apart from the write it is meant to prevent.
 */
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    from: (table: string) => {
      touched.push(table);
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
        }),
        insert: () => ({
          select: () => ({ maybeSingle: async () => ({ data: { id: 'v1' }, error: null }) }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
    },
  }),
}));

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

/**
 * Next's redirect throws to unwind the request, and the real one is not
 * importable here. Throwing a recognisable sentinel keeps a successful write
 * distinguishable from a refusal: a refusal never reaches it.
 */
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

const { createVehicle, updateVehicle, setVehicleActive } = await import('./actions');

function asRole(role: string): void {
  session.user = { id: 'u1', email: 'someone@demo.invalid' };
  session.profile = { id: 'u1', email: 'someone@demo.invalid', role, is_active: true };
}

/** A payload that passes vehicleSchema, so nothing is refused by validation. */
function validVehicle(): FormData {
  const form = new FormData();
  form.set('registration_no', 'TEST-AC11');
  form.set('make', 'Volvo');
  form.set('model', 'FH16');
  form.set('vehicle_type', 'tractor');
  form.set('fuel_type', 'diesel');
  // Required. Left out of the first draft of this file, and only the
  // positive control below caught it: a driver is refused before validation
  // runs, so every refusal test passed against a payload that never parsed.
  form.set('current_odometer_km', '120000');
  return form;
}

function retirement(): FormData {
  const form = new FormData();
  form.set('id', '20000000-0000-4000-8000-000000000009');
  form.set('active', 'false');
  return form;
}

beforeEach(() => {
  touched = [];
  session.user = null;
  session.profile = null;
});

describe('vehicle write actions refuse a driver (AC-11)', () => {
  it('createVehicle refuses a driver, and writes nothing', async () => {
    asRole('driver');

    const state = await createVehicle({}, validVehicle());

    expect(state.error).toBeTruthy();
    expect(state.fieldErrors).toBeUndefined();
    expect(touched).not.toContain('vehicles');
  });

  it('updateVehicle refuses a driver, and writes nothing', async () => {
    asRole('driver');

    const form = validVehicle();
    form.set('id', '20000000-0000-4000-8000-000000000009');

    const state = await updateVehicle({}, form);

    expect(state.error).toBeTruthy();
    expect(touched).not.toContain('vehicles');
  });

  it('setVehicleActive refuses a driver, and writes nothing', async () => {
    asRole('driver');

    // This one throws rather than returning state: it is invoked as a form
    // action with no error surface to return to.
    await expect(setVehicleActive(retirement())).rejects.toThrow();
    expect(touched).not.toContain('vehicles');
  });

  it('refuses a signed-out caller the same way', async () => {
    const created = await createVehicle({}, validVehicle());

    expect(created.error).toBeTruthy();
    expect(touched).not.toContain('vehicles');
  });
});

/**
 * The control. Without these, every assertion above would still pass against
 * an action that wrote to no table at all, or a recorder that never recorded
 * -- the failure mode that made two earlier e2e tests pass vacuously.
 */
describe('the same actions do reach the database for a role that may write', () => {
  it('createVehicle writes for an editor', async () => {
    asRole('editor');

    // Success ends in redirect(), which throws by design.
    await expect(createVehicle({}, validVehicle())).rejects.toBeInstanceOf(Redirected);
    expect(touched).toContain('vehicles');
  });

  it('setVehicleActive writes for a fleet manager', async () => {
    asRole('fleet_manager');

    await expect(setVehicleActive(retirement())).resolves.toBeUndefined();
    expect(touched).toContain('vehicles');
  });
});
