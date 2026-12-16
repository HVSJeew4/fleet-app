import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * Change 010 / T5. Spec FR-4, FR-7, FR-11, FR-13.
 *
 * Every refusal happens before the database: `touched` records each table and
 * RPC, and a refused call may hold nothing but the profiles read behind the
 * session. Positive controls show a good file does reach fn_import.
 */

let touched: string[] = [];
let rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];

type DbError = { code?: string; hint?: string; message?: string } | null;
const db: { rpcResult: { data: unknown; error: DbError } } = {
  rpcResult: { data: null, error: null },
};
const session: { user: { id: string } | null; profile: unknown } = {
  user: null,
  profile: null,
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: session.user } }) },
    rpc: async (fn: string, args: Record<string, unknown>) => {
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
      };
    },
  }),
}));

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { importFile, undoImport } = await import('./actions');
const { strings } = await import('@/lib/strings');
const { MAX_FILE_BYTES } = await import('./limits');

const sample = readFileSync(join(process.cwd(), 'docs/samples/import-sample.xlsx'));
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const RUN = '60000000-0000-4000-8000-000000000001';
const okCounts = {
  vehicles: { new: 3, skipped: 0 },
  documents: { new: 4, skipped: 0 },
  maintenance: { new: 6, skipped: 0 },
  parts: { new: 2, skipped: 1 },
};

function asRole(role: string) {
  session.user = { id: 'u1' };
  session.profile = { id: 'u1', email: 'x@demo.invalid', role, is_active: true };
}

function upload(
  intent: 'check' | 'run',
  file: File = new File([sample], 'fleet.xlsx', { type: XLSX }),
): FormData {
  const f = new FormData();
  f.set('intent', intent);
  f.set('file', file);
  return f;
}

const idle = { phase: 'idle' } as const;

beforeEach(() => {
  touched = [];
  rpcCalls = [];
  db.rpcResult = { data: null, error: null };
});

describe('importFile', () => {
  for (const role of ['owner', 'editor', 'driver']) {
    it(`refuses the ${role} before the database`, async () => {
      asRole(role);
      expect(await importFile(idle, upload('check'))).toEqual({
        phase: 'error',
        message: strings.errors.notPermitted,
      });
      expect(touched.filter((t) => t !== 'profiles')).toEqual([]);
    });
  }

  it('refuses a file that is not .xlsx, or too large, before parsing', async () => {
    asRole('fleet_manager');
    expect(
      await importFile(idle, upload('check', new File(['a,b'], 'fleet.csv'))),
    ).toEqual({
      phase: 'error',
      message: strings.import.parse.notXlsx,
    });
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'big.xlsx');
    expect(await importFile(idle, upload('check', big))).toEqual({
      phase: 'error',
      message: strings.import.parse.tooLarge,
    });
    expect(rpcCalls).toEqual([]);
  });

  it('returns parse problems without calling fn_import', async () => {
    asRole('fleet_manager');
    const r = await importFile(
      idle,
      upload('check', new File([new Uint8Array([1, 2, 3])], 'junk.xlsx')),
    );
    expect(r).toMatchObject({ phase: 'checked', ok: false, totalIssues: 1 });
    expect(rpcCalls).toEqual([]);
  });

  it('checks as a dry run and reports the counts', async () => {
    asRole('fleet_manager');
    db.rpcResult = {
      data: {
        ok: true,
        dry_run: true,
        run_id: null,
        errors: [],
        warnings: [],
        counts: okCounts,
      },
      error: null,
    };
    const r = await importFile(idle, upload('check'));
    expect(rpcCalls[0]?.fn).toBe('fn_import');
    expect(rpcCalls[0]?.args).toMatchObject({
      p_file_name: 'fleet.xlsx',
      p_dry_run: true,
    });
    expect((rpcCalls[0]?.args.p_sheets as { vehicles: unknown[] }).vehicles).toHaveLength(
      3,
    );
    expect(r).toMatchObject({
      phase: 'checked',
      ok: true,
      fileName: 'fleet.xlsx',
      counts: okCounts,
    });
  });

  it('runs for real only with intent run, and returns the run', async () => {
    asRole('fleet_manager');
    db.rpcResult = {
      data: {
        ok: true,
        dry_run: false,
        run_id: RUN,
        errors: [],
        warnings: [],
        counts: okCounts,
      },
      error: null,
    };
    const r = await importFile(idle, upload('run'));
    expect(rpcCalls[0]?.args).toMatchObject({ p_dry_run: false });
    expect(r).toEqual({ phase: 'imported', runId: RUN, counts: okCounts });
  });

  it('shows database errors in the workbook’s words, and caps them at 200', async () => {
    asRole('fleet_manager');
    const errors = Array.from({ length: 250 }, (_, i) => ({
      sheet: 'vehicles',
      row: i + 2,
      column: 'registration_no',
      code: 'vehicle_exists',
    }));
    db.rpcResult = {
      data: {
        ok: false,
        dry_run: false,
        run_id: null,
        errors,
        warnings: [],
        counts: okCounts,
      },
      error: null,
    };
    const r = await importFile(idle, upload('run'));
    expect(r).toMatchObject({ phase: 'checked', ok: false, totalIssues: 250 });
    if (r.phase !== 'checked') return;
    expect(r.issues).toHaveLength(200);
    expect(r.issues[0]).toEqual({
      sheet: strings.import.sheets.vehicles,
      row: 2,
      column: strings.import.columns.vehicles.registration_no,
      message: strings.import.codes.vehicle_exists,
    });
  });

  it('maps a 42501 from the database', async () => {
    asRole('fleet_manager');
    db.rpcResult = { data: null, error: { code: '42501' } };
    expect(await importFile(idle, upload('check'))).toEqual({
      phase: 'error',
      message: strings.errors.notPermitted,
    });
  });
});

describe('undoImport', () => {
  function undoForm(id: string) {
    const f = new FormData();
    f.set('id', id);
    return f;
  }

  for (const role of ['fleet_manager', 'editor', 'driver']) {
    it(`refuses the ${role} before the database`, async () => {
      asRole(role);
      expect(await undoImport({}, undoForm(RUN))).toEqual({
        error: strings.errors.notPermitted,
      });
      expect(rpcCalls).toEqual([]);
    });
  }

  it('undoes as the Owner', async () => {
    asRole('owner');
    db.rpcResult = { data: { vehicles: 3 }, error: null };
    expect(await undoImport({}, undoForm(RUN))).toEqual({ done: true });
    expect(rpcCalls).toEqual([{ fn: 'fn_undo_import', args: { p_run_id: RUN } }]);
  });

  it('explains a refusal by its hint', async () => {
    asRole('owner');
    db.rpcResult = { data: null, error: { code: 'P0001', hint: 'has_trips' } };
    expect(await undoImport({}, undoForm(RUN))).toEqual({
      error: strings.import.undo.has_trips,
    });
  });

  it('refuses a malformed id without calling the database', async () => {
    asRole('owner');
    expect(await undoImport({}, undoForm('nope'))).toEqual({
      error: strings.errors.notFound,
    });
    expect(rpcCalls).toEqual([]);
  });
});
