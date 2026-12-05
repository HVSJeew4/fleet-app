import process from 'node:process';

import { defineConfig, devices } from '@playwright/test';

// Playwright is a plain Node process, so it does not read .env.local the way
// Next.js does. Without this, DEMO_PASSWORD had to be exported into the shell
// on every run -- and forgetting meant all 25 specs skipped themselves and
// Playwright exited 0, which reads as a pass everywhere that only checks the
// exit code. A skipped suite proving nothing must not be able to look green.
//
// Precedence matches `node --env-file`: an exported variable still wins.
for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file);
  } catch {
    // Absent is ordinary: CI sets real environment variables and ships neither.
  }
}

/**
 * End-to-end tests. Change 001-foundation-auth-shell / T13, extended by
 * change 002-vehicles-documents-detail / T16.
 *
 * The console and driver projects exist from the start because the two
 * experiences are tested at different viewports -- the driver app is a phone
 * app (ARCHITECTURE 9.1) and testing it at 1280px would prove nothing.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // The web server is `npm run dev`, so the first request to each route pays
  // for compiling it. On this machine the vehicle list took 23s cold, which
  // is under Playwright's 30s default by less than it takes to add one more
  // section to the page. The tests are not slow; the first compile is.
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'console',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'driver',
      use: { ...devices['Pixel 7'] },
      // The console journeys are console journeys. Running the vehicle list
      // at phone width would test a layout nobody uses -- the console is a
      // desktop screen (ARCHITECTURE 9.1) and the driver app is the one that
      // has to work on a phone.
      // responsive.spec.ts is AC-18, which is about the console, and it sets
      // its own viewports -- 1280, 768 and 375. Running it here would override
      // the Pixel 7 emulation it inherits and re-prove the console project's
      // result under a device the criterion never mentions.
      testIgnore: ['**/vehicles.spec.ts', '**/responsive.spec.ts'],
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
