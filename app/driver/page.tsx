import type { Metadata } from 'next';

import { DriverApp } from '@/features/trips/components/driver/driver-app';
import { driverSnapshot } from '@/features/trips/driver-queries';
import type { DriverSnapshot } from '@/features/trips/types';
import { requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

export const metadata: Metadata = { title: strings.driver.home };

/**
 * Driver app entry.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-12, FR-18. Design D3, D8.
 *
 * The server loads the driver snapshot under the driver's session and hands
 * it to the one client app that draws every screen. If the snapshot cannot be
 * read, the page still renders: the client falls back to the last snapshot it
 * stored on the phone, rather than showing "no open trip" when the truth is
 * "could not load".
 */
export default async function DriverHomePage() {
  const user = await requireRole(['driver']);

  let snapshot: DriverSnapshot | null = null;
  try {
    snapshot = await driverSnapshot(user.id);
  } catch (error: unknown) {
    console.error('Driver snapshot failed to load', error);
  }

  return <DriverApp initialSnapshot={snapshot} />;
}
