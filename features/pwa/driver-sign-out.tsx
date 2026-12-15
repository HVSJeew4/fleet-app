'use client';

import { useTransition } from 'react';

import { signOut } from '@/app/(auth)/login/actions';
import { strings } from '@/lib/strings';
import { clearSnapshot } from '@/offline/db';

/**
 * Sign out of the driver app, forgetting what this phone cached.
 *
 * Change 005-driver-trips-offline / T7 (follow-up from T6).
 *
 * Phones are shared between drivers. The worker's cached /driver page and the
 * Dexie snapshot both hold the last driver's trip and history, so both are
 * cleared before the session ends. The outbox is kept on purpose: unsent
 * items are a driver's work and must never be lost.
 */

// Must match PAGES_CACHE in public/sw.js.
const DRIVER_PAGES_CACHE = 'fleet-driver-pages-v1';

async function clearDriverCaches(): Promise<void> {
  try {
    if ('caches' in window) await caches.delete(DRIVER_PAGES_CACHE);
  } catch {
    // Cache Storage unavailable: nothing was cached.
  }
  try {
    await clearSnapshot();
  } catch {
    // IndexedDB unavailable: nothing was stored.
  }
}

export function DriverSignOutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await clearDriverCaches();
          await signOut();
        })
      }
      className="rounded-md px-3 text-sm font-medium text-foreground/80 disabled:opacity-50"
    >
      {strings.auth.signOut}
    </button>
  );
}
