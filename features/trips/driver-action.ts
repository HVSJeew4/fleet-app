import 'server-only';

import type { z } from 'zod';

import { authorizeRole, DRIVER_WRITE_ROLES, NotPermittedError, type SessionUser } from '@/lib/auth';

import { fieldErrorsFrom, type ActionResult } from './schema';

/**
 * The first two steps of every driver write action (FR-6 .. FR-8): the
 * driver role, then Zod. Shared by features/trips/actions.ts and
 * features/refuels/actions.ts so the order cannot drift between them.
 *
 * Change 005-driver-trips-offline / T4. Design D6.
 *
 * Returns either the session user and the parsed payload, or the refusal to
 * hand straight back. Any other thrown error propagates: the client treats a
 * throw as "offline" and keeps the item pending.
 */
export async function driverActionInput<T>(
  schema: z.ZodType<T>,
  payload: unknown
): Promise<{ user: SessionUser; data: T } | { refused: ActionResult }> {
  let user: SessionUser;
  try {
    user = await authorizeRole(DRIVER_WRITE_ROLES);
  } catch (error) {
    if (error instanceof NotPermittedError) return { refused: { ok: false, code: 'forbidden' } };
    throw error;
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return { refused: { ok: false, code: 'invalid', fieldErrors: fieldErrorsFrom(parsed.error) } };
  }
  return { user, data: parsed.data };
}

export const DRIVER_PATH = '/driver';
