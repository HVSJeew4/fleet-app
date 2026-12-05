import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * The seam is the Supabase client, not getSessionUser. authorizeRole calls
 * getSessionUser through a module-local binding, so spying on the export does
 * not intercept it -- mocking the client is both the thing that works and the
 * more faithful fake: it exercises the real session-to-profile path, including
 * the is_active check that FR-31 turns on.
 */
const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
      }),
    }),
  }),
}));

const { authorizeRole, NotPermittedError, VEHICLE_WRITE_ROLES, CONSOLE_ROLES, homeForRole } =
  await import('./auth');

/**
 * Spec AC-11, FR-35.
 *
 * AC-11 has two halves. The redirect half is covered by tests/e2e -- a driver
 * sent to /app/vehicles lands on /driver. This is the other half: a driver who
 * never visits that page and posts straight to the server action.
 *
 * The e2e suite cannot reach that half. Playwright drives a browser, and a
 * browser only invokes a server action from a page that rendered it -- the
 * page a driver is redirected away from. So the redirect is the only thing a
 * browser can demonstrate, and the redirect is not the boundary. `requireRole`
 * redirects and guards pages; `authorizeRole` throws and guards actions. A
 * driver bypassing the first still meets the second.
 */

describe('authorizeRole (AC-11)', () => {
  const asRole = (role: string, isActive = true) => {
    session.user = { id: 'u1', email: 'someone@demo.invalid' };
    session.profile = { id: 'u1', email: 'someone@demo.invalid', role, is_active: isActive };
  };

  it('refuses a driver every role that may write a vehicle', async () => {
    asRole('driver');

    for (const _ of VEHICLE_WRITE_ROLES) {
      await expect(authorizeRole(VEHICLE_WRITE_ROLES)).rejects.toBeInstanceOf(NotPermittedError);
    }
  });

  it('refuses a signed-out caller', async () => {
    session.user = null;
    session.profile = null;

    await expect(authorizeRole(VEHICLE_WRITE_ROLES)).rejects.toBeInstanceOf(NotPermittedError);
  });

  it('refuses a deactivated fleet manager (FR-31)', async () => {
    asRole('fleet_manager', false);

    await expect(authorizeRole(VEHICLE_WRITE_ROLES)).rejects.toBeInstanceOf(NotPermittedError);
  });

  it('admits each role the matrix grants vehicle writes', async () => {
    for (const role of VEHICLE_WRITE_ROLES) {
      asRole(role);
      await expect(authorizeRole(VEHICLE_WRITE_ROLES)).resolves.toMatchObject({
        profile: { role },
      });
    }
  });
});

describe('the role matrix itself (ARCHITECTURE 6.2)', () => {
  it('never lets a driver write a vehicle', () => {
    // Deny by default. If this list ever grows a 'driver', AC-11 is lost
    // whatever authorizeRole does.
    expect(VEHICLE_WRITE_ROLES).not.toContain('driver');
  });

  it('keeps drivers out of the console roles', () => {
    expect(CONSOLE_ROLES).not.toContain('driver');
  });

  it('sends a driver home to the driver area', () => {
    expect(homeForRole('driver')).toBe('/driver');
    expect(homeForRole('owner')).not.toBe('/driver');
  });
});
