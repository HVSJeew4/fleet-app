'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { authorizeRole, NotPermittedError } from '@/lib/auth';
import type { Json } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import { checkFile, parseWorkbook, type ImportIssue } from './parse';
import {
  countsOf,
  describeIssue,
  MAX_SHOWN,
  undoMessage,
  type DbReport,
  type SheetCounts,
} from './report';

/**
 * Check, run and undo an import.
 *
 * Change 010-excel-import-demo-polish / T5. Spec FR-4, FR-5, FR-7, FR-11,
 * FR-13. Design D2.
 *
 * Check and run are one action with an `intent`, so they take exactly the same
 * path: role, file checks, zip guard, SheetJS, Zod, then fn_import under the
 * caller's session. Run re-reads the file the user chose again; nothing from
 * the check is posted back or kept (D2). fn_import re-validates everything,
 * so a check that passed an hour ago proves nothing to the run (EC-6).
 */

export type ImportState =
  | { phase: 'idle' }
  | { phase: 'error'; message: string }
  | {
      phase: 'checked';
      fileName: string;
      fileSize: number;
      ok: boolean;
      counts: SheetCounts;
      issues: ImportIssue[];
      totalIssues: number;
      warnings: ImportIssue[];
      totalWarnings: number;
    }
  | { phase: 'imported'; runId: string; counts: SheetCounts };

export type UndoState = { error?: string; done?: boolean };

const IMPORT_PATH = '/app/import';

function checked(
  file: File,
  ok: boolean,
  counts: SheetCounts,
  issues: ImportIssue[],
  warnings: ImportIssue[],
): ImportState {
  return {
    phase: 'checked',
    fileName: file.name,
    fileSize: file.size,
    ok,
    counts,
    issues: issues.slice(0, MAX_SHOWN),
    totalIssues: issues.length,
    warnings: warnings.slice(0, MAX_SHOWN),
    totalWarnings: warnings.length,
  };
}

export async function importFile(
  _previous: ImportState,
  formData: FormData,
): Promise<ImportState> {
  try {
    await authorizeRole(['fleet_manager']);
  } catch (error) {
    if (error instanceof NotPermittedError)
      return { phase: 'error', message: strings.errors.notPermitted };
    throw error;
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0)
    return { phase: 'error', message: strings.import.parse.notXlsx };
  const refused = checkFile(file.name, file.size);
  if (refused !== null) return { phase: 'error', message: refused };

  const run = formData.get('intent') === 'run';
  const parsed = parseWorkbook(new Uint8Array(await file.arrayBuffer()));
  if (!parsed.ok) return checked(file, false, countsOf(undefined), parsed.issues, []);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('fn_import', {
    p_file_name: file.name.slice(0, 255),
    p_sheets: parsed.sheets as unknown as Json,
    p_dry_run: !run,
  });
  if (error) {
    if (error.code === '42501')
      return { phase: 'error', message: strings.errors.notPermitted };
    console.error('[import] fn_import failed', error.code, error.message);
    return { phase: 'error', message: strings.errors.saveFailed };
  }

  const report = data as unknown as DbReport;
  const counts = countsOf(report.counts);
  if (!report.ok || !run || report.run_id === null) {
    return checked(
      file,
      report.ok,
      counts,
      report.errors.map(describeIssue),
      report.warnings.map(describeIssue),
    );
  }

  revalidatePath(IMPORT_PATH);
  revalidatePath('/app/vehicles');
  revalidatePath('/app/parts');
  return { phase: 'imported', runId: report.run_id, counts };
}

const undoSchema = z.object({ id: z.uuid() });

export async function undoImport(
  _previous: UndoState,
  formData: FormData,
): Promise<UndoState> {
  try {
    await authorizeRole(['owner']);
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: strings.errors.notPermitted };
    throw error;
  }

  const parsed = undoSchema.safeParse({ id: formData.get('id') });
  if (!parsed.success) return { error: strings.errors.notFound };

  const supabase = await createClient();
  const { error } = await supabase.rpc('fn_undo_import', { p_run_id: parsed.data.id });
  if (error) {
    if (error.code === '42501') return { error: strings.errors.notPermitted };
    const message = undoMessage(error.hint);
    if (message !== null) return { error: message };
    console.error('[import] fn_undo_import failed', error.code, error.message);
    return { error: strings.errors.saveFailed };
  }

  revalidatePath(IMPORT_PATH);
  revalidatePath('/app/vehicles');
  revalidatePath('/app/parts');
  return { done: true };
}
