import { defineConfig } from 'vitest/config';

/**
 * Unit tests only. Change 001-foundation-auth-shell / T13.
 *
 * tests/e2e is Playwright's, and is excluded here so the two runners never try
 * to execute each other's specs.
 *
 * `.mts` so Vite loads it as ESM; `resolve.tsconfigPaths` is Vite's native
 * replacement for the vite-tsconfig-paths plugin, so the `@/` alias in
 * tsconfig.json resolves here without an extra dependency.
 */
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts', 'features/**/*.test.ts', 'offline/**/*.test.ts'],
    exclude: ['node_modules', '.next', 'tests/e2e'],
    coverage: {
      provider: 'v8',
      include: ['lib/domain/**/*.ts'],
      exclude: ['**/*.test.ts'],
      // lib/domain is the arithmetic the alerts hang off. It is the one part of
      // change 001 that runs without a database, so it carries the test weight.
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
