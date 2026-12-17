import { z } from 'zod';

import { Constants } from '@/lib/database.types';
import type { UserRole } from '@/lib/db';
import { strings } from '@/lib/strings';

/**
 * Users: forms and their server checks (CLAUDE.md rule 4).
 *
 * Change 010-excel-import-demo-polish / T9. Spec FR-17, FR-18. Design D6.
 *
 * The role ceiling is the database's (0007 policies, 0023 guard); the
 * choices offered here only keep the form honest.
 */

export const USER_ROLES = Constants.public.Enums.user_role;

/** Roles a caller may hand out: an Owner any, a Fleet Manager any but Owner. */
export function assignableRoles(caller: UserRole): readonly UserRole[] {
  if (caller === 'owner') return USER_ROLES;
  if (caller === 'fleet_manager') return USER_ROLES.filter((r) => r !== 'owner');
  return [];
}

/** May `caller` change this row's role or active flag? Never their own. */
export function mayManage(
  caller: { id: string; role: UserRole },
  row: { id: string; role: UserRole },
): boolean {
  if (caller.id === row.id) return false;
  if (caller.role === 'owner') return true;
  return caller.role === 'fleet_manager' && row.role !== 'owner';
}

const v = strings.users.validation;

export const roleUpdateSchema = z.object({
  id: z.uuid(),
  role: z.enum(USER_ROLES, { error: v.role }),
});

export const activeUpdateSchema = z.object({
  id: z.uuid(),
  is_active: z.enum(['true', 'false']).transform((s) => s === 'true'),
});

export const addPersonSchema = z.object({
  email: z.string().trim().min(1, v.email).max(320).pipe(z.email(v.email)),
  full_name: z.string().trim().min(1, v.fullName).max(120),
  role: z.enum(USER_ROLES, { error: v.role }),
  phone: z.preprocess(
    (x) => (typeof x === 'string' && x.trim() === '' ? undefined : x),
    z.string().trim().max(40).optional(),
  ),
});

export type AddPersonInput = z.infer<typeof addPersonSchema>;
export type UserActionState = {
  error?: string;
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
};
