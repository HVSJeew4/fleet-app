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
    ];
  },
};

export default nextConfig;
