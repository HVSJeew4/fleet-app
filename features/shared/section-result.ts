import 'server-only';

import { getSessionUser } from '@/lib/auth';
import type { UserRole } from '@/lib/db';

/**
 * What one section of the vehicle detail page got back.
 *
 * Change 002-vehicles-documents-detail / T6. Decision D5, spec FR-23.
 *
 * The four states are kept apart on purpose. "No open issues" and "no open
 * breakdowns" are safety claims about a truck, and a failed query that renders
 * as an empty list makes that claim falsely, silently, and in exactly the
 * place where someone is deciding whether a vehicle is fit to drive.
 *
 * A note on `denied`, because the obvious implementation is wrong. RLS does
 * not refuse a SELECT — it filters the rows out, so a driver reading
 * maintenance_records gets zero rows and no error. Denial is therefore not
 * something the database tells us; it is something we know from the caller's
 * role and the matrix in ARCHITECTURE 6.2. That is why the allowed roles are
 * an argument here rather than an error code we hope to catch.
 */
export type SectionResult<T> =
  | { status: 'ok'; rows: T[]; total: number }
  | { status: 'denied' }
  | { status: 'failed' };

/**
 * Run one section's query under a role check.
 *
 * `allowed` is the matrix row for the table being read. `run` returns the
 * bounded page of rows and the true total — bounded in the query, never by
 * slicing in the component (decision D7).
 *
 * Every error becomes `failed`. The message is logged on the server and never
 * reaches the page: a Postgres error string tells a reader about the schema
 * and tells them nothing useful about their truck.
 */
export async function loadSection<T>(
  allowed: readonly UserRole[],
  run: () => Promise<{ rows: T[]; total: number }>
): Promise<SectionResult<T>> {
  const user = await getSessionUser();
  if (user === null || !allowed.includes(user.profile.role)) {
    return { status: 'denied' };
  }

  try {
    const { rows, total } = await run();
    return { status: 'ok', rows, total };
  } catch (error) {
    console.error('[section] query failed', error);
    return { status: 'failed' };
  }
}
