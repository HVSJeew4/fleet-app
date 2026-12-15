/**
 * Driver app service worker.
 *
 * Change 005-driver-trips-offline / T6. Spec FR-19, design D7 (fallback).
 *
 * Why hand-written and not Serwist: @serwist/turbopack 9.6 bundles the worker
 * with esbuild or esbuild-wasm at request/build time and has no other path.
 * Neither is installed, and adding one is a new dependency. D7 names this file
 * as the fallback, with the same two strategies:
 *
 *   - navigations under /driver: network first, falling back to the cache, so
 *     the app opens with no signal (the outbox does the rest);
 *   - /_next/static/*: stale-while-revalidate. Those files are content-hashed,
 *     so a cached copy is never wrong, and the background refresh is cheap.
 *
 * "Precache the build assets" becomes "cache the assets the driver shell
 * actually loads": the first online visit to /driver fills the static cache
 * through the fetch handler below. A plain worker cannot know the build
 * manifest without a build step, and caching only what the driver uses is
 * also smaller.
 *
 * Out of scope on purpose: non-GET requests (server actions are POSTs),
 * cross-origin requests (Supabase), and RSC fetches made by client-side
 * navigation, which are not `navigate` requests and go straight to network.
 *
 * Registered from features/pwa/register-sw.tsx, production only, with scope
 * /driver. Plain JS, no imports: it is served as-is from public/.
 */

const VERSION = 'v1';
const PAGES_CACHE = `fleet-driver-pages-${VERSION}`;
const STATIC_CACHE = `fleet-driver-static-${VERSION}`;
const KNOWN_CACHES = [PAGES_CACHE, STATIC_CACHE];

const SHELL_URL = '/driver';
const DRIVER_PREFIX = '/driver';
const STATIC_PREFIX = '/_next/static/';

/**
 * Hashed assets from earlier deploys are never requested again, and the file
 * name of this worker does not change per deploy, so trim rather than rely on
 * a version bump to clear them.
 */
const STATIC_MAX_ENTRIES = 150;

/**
 * Only a real page is worth keeping. A redirect (to /login after the session
 * expires) or an error must never become the offline copy of /driver.
 */
function isCacheablePage(response) {
  return response.ok && !response.redirected && response.type === 'basic';
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  // keys() returns insertion order: drop the oldest first.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maxEntries)).map((k) => cache.delete(k)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Best effort: the driver is normally signed in when the worker
      // installs, because it is registered from inside /driver.
      try {
        const response = await fetch(SHELL_URL, { credentials: 'same-origin' });
        if (isCacheablePage(response)) {
          const cache = await caches.open(PAGES_CACHE);
          await cache.put(SHELL_URL, response);
        }
      } catch {
        // Offline at install time: the first online navigation fills it.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('fleet-driver-') && !KNOWN_CACHES.includes(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheablePage(response)) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = (await cache.match(request)) || (await cache.match(SHELL_URL));
    return cached || Response.error();
  }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(event.request, response.clone());
        await trimCache(STATIC_CACHE, STATIC_MAX_ENTRIES);
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && url.pathname.startsWith(DRIVER_PREFIX)) {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

