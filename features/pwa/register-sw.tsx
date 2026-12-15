'use client';

import { useEffect } from 'react';

/**
 * Registers the driver service worker (public/sw.js).
 *
 * Change 005-driver-trips-offline / T6. Spec FR-19, design D7.
 *
 * Production only: in development a worker caching pages and chunks hides
 * every edit behind a stale copy. Scope /driver keeps it away from the
 * console, which has no offline story and should always be live.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js', { scope: '/driver', updateViaCache: 'none' })
      .catch((error: unknown) => {
        // Not fatal: the app still works online without a worker.
        console.error('Service worker registration failed', error);
      });
  }, []);

  return null;
}
