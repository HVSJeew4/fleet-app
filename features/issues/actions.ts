'use server';

import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { z } from 'zod';

import { authorizeRole, ISSUE_WRITE_ROLES, NotPermittedError, type SessionUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  consoleIssueFromFormData,
  consoleIssueSchema,
  issueStatusFromFormData,
  issueStatusTargetSchema,
  type ConsoleIssueFieldErrors,
  type ConsoleIssueFormState,
  type IssueStatusState,
} from './schema';

/**
 * Console writes for issues: move one forward, or log one on a driver's
 * behalf.
 *
 * Change 006-issue-reporting / T4 (console). Spec FR-11, FR-12, NFR-1,
 * AC-10, EC-2. Design D8, D10.
 *
 * Same order as every action since change 002: authorizeRole, then Zod on the
 * server, then the write under the caller's session. Whether a status change
 * is allowed is the database's call (0017's forward-only guard); this maps
 * its answer to a message. The driver's report action lives in
 * driver-actions.ts.
 */

const ISSUES_PATH = '/app/issues';
const VEHICLES_PATH = '/app/vehicles';

type DbError = { code?: string; message?: string; hint?: string };

function fieldErrorsFrom(error: z.ZodError): ConsoleIssueFieldErrors {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out as ConsoleIssueFieldErrors;
}

async function guard(): Promise<{ user: SessionUser } | { error: string }> {
  try {
    return { user: await authorizeRole(ISSUE_WRITE_ROLES) };
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }
}

function writeError(error: DbError): { error: string } {
  if (error.code === '42501') return { error: strings.issues.errors.forbidden };
  if (error.code === '22023') return { error: strings.issues.errors.invalidTransition };
  return { error: strings.errors.saveFailed };
}

/**
 * Move an issue to acknowledged, in_progress or resolved (FR-11).
 *
 * A backwards move raises 22023 in the database -- most often because a
 * repair resolved the issue in another tab (EC-2) -- and the caller is told to
 * reload. An update RLS filters out changes no row and raises nothing, so 0
 * rows is "not found".
 */
export async function setIssueStatus(
  _previous: IssueStatusState,
  formData: FormData
): Promise<IssueStatusState> {
  const allowed = await guard();
  if ('error' in allowed) return allowed;

  const parsed = issueStatusTargetSchema.safeParse(issueStatusFromFormData(formData));
  if (!parsed.success) return { error: strings.issues.errors.notFound };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('issues')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.id)
    .select('id, vehicle_id');

  if (error !== null) return writeError(error);
  const updated = data?.[0];
  if (updated === undefined) return { error: strings.issues.errors.notFound };

  revalidatePath(ISSUES_PATH);
  revalidatePath(`${ISSUES_PATH}/${updated.id}`);
  revalidatePath(`${VEHICLES_PATH}/${updated.vehicle_id}`);
  return { ok: true };
}

/**
 * Log an issue from the console (FR-12). reported_by is the caller, never a
 * form field; there is no trip and no driver fix.
 */
export async function createIssue(
  _previous: ConsoleIssueFormState,
  formData: FormData
): Promise<ConsoleIssueFormState> {
  const allowed = await guard();
  if ('error' in allowed) return allowed;

  const parsed = consoleIssueSchema.safeParse(consoleIssueFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('issues')
    .insert({ ...parsed.data, reported_by: allowed.user.id })
    .select('id')
    .single();

  if (error !== null) return writeError(error);

  revalidatePath(ISSUES_PATH);
  revalidatePath(`${VEHICLES_PATH}/${parsed.data.vehicle_id}`);
  redirect(`${ISSUES_PATH}/${data.id}` as Route);
}
