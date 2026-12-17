import type { NextConfig } from 'next';

/**
 * Change 001-foundation-auth-shell / T13.
 *
 * ARCHITECTURE 6.4: "Security headers and HTTPS everywhere, which Vercel
 * provides by default." Vercel gives HTTPS; the headers below are ours.
 *
 * No CSP yet: Next's inline bootstrap scripts need a nonce to be locked down
 * properly, and getting that wrong breaks the app silently in production.
 * It belongs with the deployment change, not here.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  // Change 010 / T5, spec FR-14: the import posts the workbook (up to 2 MB)
  // to a server action. The client refuses a larger file before it is sent.
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
        ],
      },
      {
        // Change 005 / T6, design D7. The worker must never be served from
        // the HTTP cache, or a fixed worker waits a day to reach the phones.
        // Next merges these with the headers above rather than replacing them.
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
