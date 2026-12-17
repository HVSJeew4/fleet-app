'use server';

import { revalidatePath } from 'next/cache';

import { authorizeRole, NotPermittedError } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  activeUpdateSchema,
  addPersonSchema,
  roleUpdateSchema,
  type UserActionState,
} from './schema';

/**
 * Users: change a role, (de)activate, add a person.
 *
 * Change 010-excel-import-demo-polish / T9. Spec FR-17, FR-18. Design D6.
 *
 * authorizeRole, Zod, then the write under the caller's session: RLS (0007)
 * and the profile guard (0023) decide. A denied update matches no row, so
 * "0 rows" is reported as not permitted, never as success.
 */

const USERS_PATH = '/app/users';
const MANAGERS = ['owner', 'fleet_manager'] as const;

type DbError = { code?: string; hint?: string; message?: string };

function dbError(error: DbError): UserActionState {
  const map: Record<string, string> = strings.users.errors;
  const known = error.hint === undefined ? undefined : map[error.hint];
  if (known !== undefined) return { error: known };
  if (error.code === '42501') return { error: strings.errors.notPermitted };
  console.error('[users] write failed', error.code, error.message);
  return { error: strings.errors.saveFailed };
}

async function guard(): Promise<UserActionState | null> {
  try {
    await authorizeRole(MANAGERS);
    return null;
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message };
    throw error;
  }
}

export async function updateRole(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = roleUpdateSchema.safeParse({
    id: formData.get('id'),
    role: formData.get('role'),
  });
  if (!parsed.success) return { error: strings.users.validation.role };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .update({ role: parsed.data.role })
    .eq('id', parsed.data.id)
    .select('id');
  if (error) return dbError(error);
  if (data.length === 0) return { error: strings.errors.notPermitted };
  revalidatePath(USERS_PATH);
  return { ok: true, message: strings.users.saved };
}

export async function setActive(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = activeUpdateSchema.safeParse({
    id: formData.get('id'),
    is_active: formData.get('is_active'),
  });
  if (!parsed.success) return { error: strings.errors.notFound };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active: parsed.data.is_active })
    .eq('id', parsed.data.id)
    .select('id');
  if (error) return dbError(error);
  if (data.length === 0) return { error: strings.errors.notPermitted };
  revalidatePath(USERS_PATH);
  return { ok: true, message: strings.users.saved };
}

export async function addPerson(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = addPersonSchema.safeParse({
    email: formData.get('email'),
    full_name: formData.get('full_name'),
    role: formData.get('role'),
    phone: formData.get('phone') ?? undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return { fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('fn_add_profile', {
    p_email: parsed.data.email,
    p_full_name: parsed.data.full_name,
    p_role: parsed.data.role,
    p_phone: parsed.data.phone,
  });
  if (error) return dbError(error);
  revalidatePath(USERS_PATH);
  return {
    ok: true,
    message: strings.users.add.done.replace('{name}', parsed.data.full_name),
  };
}
