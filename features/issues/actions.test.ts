import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 006-issue-reporting / T4 (console). Spec AC-10 (setIssueStatus and
 * createIssue parts), FR-11, FR-12, EC-2, NFR-1.
 *
 * The same proof as 004 AC-13: called directly as the Owner or a driver, a
 * console issue write is refused before it reaches the database. `touched`
 * records every table asked for; a refused action may hold nothing but the
 * `profiles` read that resolved the session. Positive controls show the
 * payloads parse and reach the database, and that the database's answers
 * (22023, 0 rows) are mapped to the right messages.
 */

let touched: string[] = [];
let updates: unknown[] = [];
let inserts: unknown[] = [];
let revalidated: string[] = [];

type DbError = { code?: string; hint?: string; message?: string } | null;

const db: {
  updateResult: { data: unknown; error: DbError };
  insertResult: { data: unknown; error: DbError };
} = {
  updateResult: { data: null, error: null },
  insertResult: { data: null, error: null },
};

const session: { user: { id: string; email: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    from: (table: string) => {
      touched.push(table);
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: session.profile }) }),
        }),
        update: (values: unknown) => {
          updates.push(values);
          return { eq: () => ({ select: async () => db.updateResult }) };
        },
        insert: (values: unknown) => {
          inserts.push(values);
          return { select: () => ({ single: async () => db.insertResult }) };
        },
      };
    },
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (path: string) => {
    revalidated.push(path);
  },
}));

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

const { setIssueStatus, createIssue } = await import('./actions');
const { strings } = await import('@/lib/strings');

const ISSUE = '60000000-0000-4000-8000-000000000001';
const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const USER = '20000000-0000-4000-8000-0000000000f1';

function asRole(role: string): void {
  session.user = { id: USER, email: 'someone@demo.invalid' };
  session.profile = { id: USER, email: 'someone@demo.invalid', role, is_active: true };
}

function form(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const statusForm = (status = 'acknowledged') => form({ id: ISSUE, status });
const issueForm = (extra: Record<string, string> = {}) =>
  form({
    vehicle_id: VEHICLE,
    category: 'tyres',
    severity: 'minor',
    description: 'Slow puncture, rear left',
    reported_at: '2026-12-14T09:30:00.000Z',
    ...extra,
  });

const NOTHING_BUT_PROFILES = (t: string) => t === 'profiles';

beforeEach(() => {
  touched = [];
  updates = [];
  inserts = [];
  revalidated = [];
  session.user = null;
  session.profile = null;
  db.updateResult = { data: [{ id: ISSUE, vehicle_id: VEHICLE }], error: null };
  db.insertResult = { data: { id: ISSUE }, error: null };
});

describe.each(['owner', 'driver'])('console issue writes refuse a %s (AC-10)', (role) => {
  it('setIssueStatus', async () => {
    asRole(role);
    const state = await setIssueStatus({}, statusForm());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
    expect(updates).toHaveLength(0);
  });

  it('createIssue', async () => {
    asRole(role);
    const state = await createIssue({}, issueForm());
    expect(state.error).toBeTruthy();
    expect(touched.every(NOTHING_BUT_PROFILES)).toBe(true);
    expect(inserts).toHaveLength(0);
  });
});

it('refuses a caller with no session', async () => {
  const state = await setIssueStatus({}, statusForm());
  expect(state.error).toBeTruthy();
  expect(updates).toHaveLength(0);
});

describe.each(['fleet_manager', 'editor'])('setIssueStatus as %s (FR-11)', (role) => {
  it('updates the status and revalidates the board, the detail and the vehicle page', async () => {
    asRole(role);
    const state = await setIssueStatus({}, statusForm('in_progress'));
    expect(state).toEqual({ ok: true });
    expect(updates).toEqual([{ status: 'in_progress' }]);
    expect(revalidated).toEqual([
      '/app/issues',
      `/app/issues/${ISSUE}`,
      `/app/vehicles/${VEHICLE}`,
    ]);
  });
});

describe('setIssueStatus maps the database answer (AC-10, EC-2)', () => {
  beforeEach(() => asRole('fleet_manager'));

  it('maps 22023 (a backwards move) to invalidTransition', async () => {
    db.updateResult = { data: null, error: { code: '22023', message: 'status cannot move back' } };
    const state = await setIssueStatus({}, statusForm());
    expect(state.error).toBe(strings.issues.errors.invalidTransition);
    expect(revalidated).toHaveLength(0);
  });

  it('maps 0 rows (RLS filtered or missing) to notFound', async () => {
    db.updateResult = { data: [], error: null };
    const state = await setIssueStatus({}, statusForm());
    expect(state.error).toBe(strings.issues.errors.notFound);
  });

  it('refuses reported as a target without touching the database', async () => {
    const state = await setIssueStatus({}, statusForm('reported'));
    expect(state.error).toBeTruthy();
    expect(updates).toHaveLength(0);
  });
});

describe('createIssue (AC-10, FR-12)', () => {
  beforeEach(() => asRole('editor'));

  it('sets reported_by from the session, never the form, and redirects to the detail', async () => {
    await expect(
      createIssue({}, issueForm({ reported_by: 'aaaaaaaa-0000-4000-8000-000000000000' }))
    ).rejects.toMatchObject({ to: `/app/issues/${ISSUE}` });

    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      vehicle_id: VEHICLE,
      category: 'tyres',
      severity: 'minor',
      description: 'Slow puncture, rear left',
      location_text: null,
      odometer_km: null,
      reported_at: '2026-12-14T09:30:00.000Z',
      reported_by: USER,
    });
    expect(inserts[0]).not.toHaveProperty('status');
    expect(inserts[0]).not.toHaveProperty('trip_id');
  });

  it('returns field errors for invalid input without touching issues', async () => {
    const state = await createIssue({}, issueForm({ vehicle_id: '', description: ' ' }));
    expect(state.fieldErrors?.vehicle_id).toBeTruthy();
    expect(state.fieldErrors?.description).toBeTruthy();
    expect(inserts).toHaveLength(0);
  });

  it('maps a database refusal to a message', async () => {
    db.insertResult = { data: null, error: { code: '42501' } };
    const state = await createIssue({}, issueForm());
    expect(state.error).toBe(strings.issues.errors.forbidden);
  });
});
