import { test, expect, type Page } from '@playwright/test';

/**
 * Role routing. Change 001-foundation-auth-shell, acceptance criterion AC-D3.
 *
 * Spec FR-34 and FR-35: each role lands on its own shell, and a user who asks
 * for the other area is redirected there rather than shown a 403.
 *
 * This is the one acceptance criterion that no amount of SQL can settle. The
 * RLS suite proves what each role may READ; this proves where each role is
 * SENT, which is proxy.ts, the session cookie and the login form working
 * together against the real project.
 *
 * Credentials come from the environment, never from the repository:
 *
 *     DEMO_PASSWORD='...' npx playwright test auth-routing
 *
 * The accounts are the demo ones from supabase/seed.sql, whose passwords are
 * set by scripts/set-demo-passwords.mjs. Without DEMO_PASSWORD the whole file
 * skips rather than failing, so CI without secrets stays green.
 */

const PASSWORD = process.env.DEMO_PASSWORD;

const CONSOLE_HOME = '/app/dashboard';
const DRIVER_HOME = '/driver';

const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const EDITOR = 'editor@demo.invalid';
const DRIVER = 'driver1@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the role-routing tests against a seeded project.'
);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  // The proxy decides the destination, so wait for it to settle rather than
  // asserting an intermediate URL.
  // /driver has no trailing segment, so do not require a slash after it.
  await page.waitForURL(/\/(app\/|driver$)/);
}

test.describe('role routing (AC-D3)', () => {
  for (const [label, email] of [
    ['owner', OWNER],
    ['fleet manager', MANAGER],
    ['editor', EDITOR],
  ] as const) {
    test(`${label} lands on the console`, async ({ page }) => {
      await signIn(page, email);
      await expect(page).toHaveURL(new RegExp(`${CONSOLE_HOME}$`));
    });
  }

  test('driver lands on the driver app', async ({ page }) => {
    await signIn(page, DRIVER);
    await expect(page).toHaveURL(new RegExp(`${DRIVER_HOME}$`));
  });

  test('driver asking for the console is sent to the driver app (FR-35)', async ({ page }) => {
    await signIn(page, DRIVER);
    await page.goto(CONSOLE_HOME);
    await expect(page).toHaveURL(new RegExp(`${DRIVER_HOME}$`));
  });

  test('console user asking for the driver app is sent to the console (FR-35)', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await page.goto(DRIVER_HOME);
    await expect(page).toHaveURL(new RegExp(`${CONSOLE_HOME}$`));
  });
});

test.describe('unauthenticated access', () => {
  test('a protected page redirects to login and remembers where it was going', async ({
    page,
  }) => {
    await page.goto(CONSOLE_HOME);
    await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fdashboard$/);
  });
});
