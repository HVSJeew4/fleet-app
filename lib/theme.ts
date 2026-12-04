/**
 * Browser-chrome colours.
 *
 * Change 001-foundation-auth-shell / T13.
 *
 * CLAUDE.md UI rules: "no custom colour hex in components". Every colour the
 * application renders is a Tailwind token defined in app/globals.css.
 *
 * These two are the exception, and this file exists so the exception lives in
 * one named place rather than inline in a layout. Next's `themeColor` metadata
 * is written into a <meta> tag that the BROWSER reads to tint its own address
 * bar and task switcher. That happens outside the document's style context, so
 * a CSS custom property resolves to nothing there — a literal is the only form
 * that works.
 *
 * Keep them in step with --background in app/globals.css: light `:root` and
 * dark `.dark`. They are the same colours, expressed where CSS cannot reach.
 */
export const BROWSER_THEME_COLORS = {
  /** Matches --background in :root. */
  light: '#ffffff',
  /** Matches --background in .dark. */
  dark: '#121418',
} as const;
