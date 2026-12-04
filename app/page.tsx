import { redirect } from 'next/navigation';

import { getSessionUser, homeForRole, LOGIN_PATH } from '@/lib/auth';

/**
 * Change 001-foundation-auth-shell / T15.
 *
 * The middleware normally handles this. This is the fallback for the case
 * where it did not run (a direct server render), so the root is never a blank
 * page.
 */
export default async function RootPage() {
  const user = await getSessionUser();
  redirect(user === null ? LOGIN_PATH : homeForRole(user.profile.role));
}
