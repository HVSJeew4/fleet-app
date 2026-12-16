import { test, expect, type Page } from '@playwright/test';

/**
 * Users.
 *
 * Change 010-excel-import-demo-polish / T9. Spec FR-17, FR-18, FR-21, AC-10.
 *
 * Writes to the live project: it changes Demo Driver C's role to Editor and
 * back, and afterAll puts it back if a step failed. Adding a person is only
 * tried with an email that has no login, which writes nothing.
 *
 *     DEMO_PASSWORD='...' npx playwright test users --project=console
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const EDITOR = 'editor@demo.invalid';
const SUBJECT = 'driver3@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the users journeys.',
);
test.skip(({ isMobile }) => isMobile, 'Console journeys run on desktop.');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

function row(page: Page, email: string) {
  return page.locator(`[data-testid="users-table"] tr[data-email="${email}"]`);
}

async function setRole(
  page: Page,
  email: string,
  label: string,
  value: string,
): Promise<void> {
  await row(page, email).getByTestId('user-role').click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await expect(row(page, email)).toHaveAttribute('data-role', value, { timeout: 30_000 });
}

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await signIn(page, MANAGER);
  await page.goto('/app/users');
  if ((await row(page, SUBJECT).getAttribute('data-role')) !== 'driver') {
    await setRole(page, SUBJECT, 'Driver', 'driver');
  }
  await page.close();
});

test('the Fleet Manager sees no Owner and has no controls on their own row', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/users');
  await expect(page.getByTestId('users-table')).toBeVisible();
  await expect(page.locator('tr[data-role="owner"]')).toHaveCount(0);
  await expect(row(page, MANAGER).getByTestId('user-role')).toHaveCount(0);
  await expect(row(page, MANAGER).getByTestId('user-active')).toHaveCount(0);
});

test('the Fleet Manager changes a driver to Editor and back', async ({ page }) => {
  await signIn(page, MANAGER);
  await page.goto('/app/users');
  await setRole(page, SUBJECT, 'Editor', 'editor');
  await page.reload();
  await expect(row(page, SUBJECT)).toHaveAttribute('data-role', 'editor');
  await setRole(page, SUBJECT, 'Driver', 'driver');
  // A Fleet Manager is never offered Owner.
  await row(page, SUBJECT).getByTestId('user-role').click();
  await expect(page.getByRole('option', { name: 'Owner', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('adding a person without a login explains what to do, and adds nobody', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/users');
  const before = await page.locator('[data-testid="users-table"] tbody tr').count();
  await page.getByTestId('user-add').click();
  await page.getByTestId('user-add-email').fill('nobody-e2e@demo.invalid');
  await page.getByTestId('user-add-name').fill('Nobody E2E');
  await page.getByTestId('user-add-submit').click();
  await expect(page.getByTestId('user-add-error')).toContainText('No login exists');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('[data-testid="users-table"] tbody tr')).toHaveCount(before);
});

test('the Owner sees everyone but cannot change their own role', async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto('/app/users');
  await expect(row(page, OWNER)).toHaveCount(1);
  await expect(row(page, OWNER).getByTestId('user-role')).toHaveCount(0);
  await expect(row(page, MANAGER).getByTestId('user-role')).toHaveCount(1);
});

test('the Editor is kept out, and Trips and fuel opens the Trips report', async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await page.goto('/app/users');
  await expect(page).not.toHaveURL(/\/app\/users/);
  await page.goto('/app/trips');
  await expect(page).toHaveURL(/\/app\/reports\/trips/);
});
