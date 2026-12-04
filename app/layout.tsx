import type { Metadata, Viewport } from 'next';
import { ThemeProvider } from 'next-themes';

import { strings } from '@/lib/strings';
import { BROWSER_THEME_COLORS } from '@/lib/theme';

import './globals.css';

/**
 * Root layout.
 *
 * Change 001-foundation-auth-shell / T13. Spec FR-41.
 *
 * `suppressHydrationWarning` on <html> is required by next-themes: the theme
 * class is written by a pre-hydration script, so the server and client markup
 * legitimately differ on that one attribute.
 */

export const metadata: Metadata = {
  title: {
    default: strings.app.name,
    template: `%s — ${strings.app.name}`,
  },
  description: strings.app.tagline,
  applicationName: strings.app.name,
  // The PWA manifest and service worker arrive with the driver app (change 004).
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Not locked: pinch-zoom is an accessibility right, and a driver in sunlight
  // may well need it (NFR-07).
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: BROWSER_THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: BROWSER_THEME_COLORS.dark },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
