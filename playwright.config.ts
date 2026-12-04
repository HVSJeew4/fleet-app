import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests. Change 001-foundation-auth-shell / T13.
 *
 * No specs yet: the four BRD journeys (ARCHITECTURE 12) arrive with the modules
 * they exercise. The config must still load, which is acceptance criterion AC-5.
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
      testIgnore: ['**/vehicles.spec.ts'],
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
