import { test, expect, type Browser, type Page } from '@playwright/test';

/**
 * Issue reporting and the issue workflow.
 *
 * Change 006-issue-reporting / T7. Spec AC-12 … AC-15. BRD 9, journeys 1 and 2.
 *
 * Runs against the real project as Demo Driver C (driver3), so it never races
 * driver.spec.ts (driver4). Every issue a journey creates is resolved before
 * the journey ends: journey 1 resolves by hand rather than saving a repair,
 * because a repair linked to an issue cannot be deleted (004 D3) and would be
 * left on live data by every run. Trips are ended; nothing is deleted.
 *
 *     DEMO_PASSWORD='...' npx playwright test issues --project=driver
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const DRIVER = 'driver3@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const OWNER = 'owner@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the issue journeys against a seeded project.'
);
test.skip(({ isMobile }) => !isMobile, 'Issue journeys run on the phone project.');
test.describe.configure({ mode: 'serial' });
// Each journey signs in two or three users and crosses both apps.
test.setTimeout(180_000);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** A desktop page signed in as a console user. */
async function consolePage(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await signIn(page, email);
  return page;
}

async function expectSynced(page: Page, timeout = 15_000): Promise<void> {
  await expect(page.getByTestId('sync-badge')).toHaveAttribute('data-unsent', '0', { timeout });
}

function digits(text: string | null): number {
  return Number((text ?? '').replace(/[^0-9]/g, ''));
}

/** End the driver's open trip, if any, 10 km after its start. */
async function ensureNoOpenTrip(page: Page): Promise<void> {
  await page.goto('/driver');
  await expect(page.getByTestId('driver-home')).toBeVisible();
  await expectSynced(page);
  if (await page.getByTestId('driver-action-end').isDisabled()) return;

  const startKm = digits(
    await page.getByTestId('driver-trip-card').locator('dd').nth(1).textContent()
  );
  await page.getByTestId('driver-action-end').click();
  await page.getByTestId('end-odometer').fill(String(startKm + 10));
  await page.getByTestId('end-fuel').fill('100');
  await page.getByTestId('end-save').click();
  await expect(page.getByTestId('driver-home')).toBeVisible();
  await expectSynced(page);
  await expect(page.getByTestId('driver-action-end')).toBeDisabled();
}

/** Start a trip on the first offered vehicle, all checks OK; return its registration. */
async function startTrip(page: Page): Promise<string> {
  await page.getByTestId('driver-action-start').click();
  await page.getByTestId('start-vehicle').click();
  const option = page.getByRole('option').first();
  const registration = ((await option.textContent()) ?? '').split('·')[0]?.trim() ?? '';
  await option.click();
  await page.getByTestId('start-fuel').fill('500');
  for (const item of ['tyres', 'lights', 'oil', 'brakes', 'warning_lights']) {
    await page.getByTestId(`check-${item}-ok`).click();
  }
  await page.getByTestId('start-save').click();
  await expect(page.getByTestId('driver-trip-registration')).toHaveText(registration);
  return registration;
}

async function reportIssue(
  page: Page,
  opts: { severity: 'minor' | 'major' | 'vehicle_stopped'; category: string; description: string; fixedCost?: string }
): Promise<void> {
  await page.getByTestId('driver-action-issue').click();
  await page.getByTestId('issue-category').click();
  await page.getByRole('option', { name: opts.category, exact: true }).click();
  await page.getByTestId(`issue-severity-${opts.severity}`).click();
  await page.getByTestId('issue-description').fill(opts.description);
  await page.getByTestId('issue-location').fill('E2E A1 km 210');
  if (opts.fixedCost !== undefined) {
    await page.getByTestId('issue-fixed').click();
    await page.getByTestId('issue-fix-notes').fill('Changed the wheel');
    await page.getByTestId('issue-cost').fill(opts.fixedCost);
  }
  await page.getByTestId('issue-save').click();
  await expect(page.getByTestId('driver-home')).toBeVisible();
}

/** Open the issue with this description from the board; return its URL. */
async function openIssue(page: Page, description: string): Promise<string> {
  await page.goto('/app/issues');
  await page.getByTestId('issue-card').filter({ hasText: description }).first().click();
  await page.waitForURL(/\/app\/issues\/[0-9a-f-]{36}$/);
  return page.url();
}

/** Open the issue's vehicle through its link on the issue page. */
async function openIssueVehicle(page: Page, issueUrl: string): Promise<void> {
  await page.goto(issueUrl);
  await page.locator('a[href^="/app/vehicles/"]').first().click();
  await page.waitForURL(/\/app\/vehicles\/[0-9a-f-]{36}$/);
}

/**
 * Resolve any open issue an earlier failed run left behind (descriptions start
 * with "E2E "). Forward-only, through the app, as the fleet manager would.
 */
async function resolveLeftovers(browser: Browser): Promise<void> {
  const fm = await consolePage(browser, MANAGER);
  for (const status of ['reported', 'acknowledged', 'in_progress']) {
    for (;;) {
      await fm.goto('/app/issues');
      const card = fm
        .locator(`[data-testid="issue-column"][data-status="${status}"]`)
        .getByTestId('issue-card')
        .filter({ hasText: /E2E / })
        .first();
      if ((await card.count()) === 0) break;
      await card.click();
      await fm.waitForURL(/\/app\/issues\/[0-9a-f-]{36}$/);
      await fm.getByTestId('issue-action-resolved').click();
      await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'resolved');
    }
  }
  await fm.context().close();
}

test.describe('issues', () => {
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await resolveLeftovers(browser);
  });

  test('AC-12: mid-trip breakdown — report, acknowledge, log repair link, resolve', async ({ page, browser }) => {
    const description = `E2E stopped ${Date.now()}`;

    await signIn(page, DRIVER);
    await ensureNoOpenTrip(page);
    const registration = await startTrip(page);
    await reportIssue(page, { severity: 'vehicle_stopped', category: 'Engine', description });
    await expectSynced(page);

    const fm = await consolePage(browser, MANAGER);
    await fm.goto('/app/issues');
    const reported = fm.locator('[data-testid="issue-column"][data-status="reported"]');
    await expect(reported.getByTestId('issue-card').filter({ hasText: description })).toHaveCount(1);

    const issueUrl = await openIssue(fm, description);
    await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'reported');
    await fm.getByTestId('issue-action-acknowledged').click();
    await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'acknowledged');

    await openIssueVehicle(fm, issueUrl);
    await expect(fm.getByRole('heading', { name: registration })).toBeVisible();
    await expect(fm.getByText('Broken down', { exact: true }).first()).toBeVisible();

    // Log repair opens the 004 form with this issue preselected. Not saved.
    await fm.goto(issueUrl);
    await fm.getByTestId('issue-log-repair').click();
    await fm.waitForURL(/\/app\/maintenance\/new\?/);
    await expect(fm.getByRole('combobox').filter({ hasText: description })).toHaveCount(1);

    await fm.goto(issueUrl);
    await fm.getByTestId('issue-action-resolved').click();
    await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'resolved');

    await openIssueVehicle(fm, issueUrl);
    await expect(fm.getByText('On trip', { exact: true }).first()).toBeVisible();
    await fm.context().close();

    await ensureNoOpenTrip(page);
  });

  test('AC-13: minor driver fix is saved resolved with its cost', async ({ page, browser }) => {
    const description = `E2E flat ${Date.now()}`;

    await signIn(page, DRIVER);
    await ensureNoOpenTrip(page);
    await startTrip(page);
    await reportIssue(page, { severity: 'minor', category: 'Tyres', description, fixedCost: '25' });
    await expectSynced(page);

    await page.getByTestId('driver-action-history').click();
    const mine = page.getByTestId('my-issue-row').filter({ hasText: description });
    await expect(mine).toHaveAttribute('data-status', 'resolved', { timeout: 15_000 });

    const fm = await consolePage(browser, MANAGER);
    await fm.goto('/app/issues');
    const resolved = fm.locator('[data-testid="issue-column"][data-status="resolved"]');
    await expect(resolved.getByTestId('issue-card').filter({ hasText: description })).toHaveCount(1);
    await openIssue(fm, description);
    await expect(fm.getByTestId('issue-driver-cost')).toContainText('€25.00');
    await fm.context().close();

    await ensureNoOpenTrip(page);
  });

  test('AC-14: an issue reported offline syncs on reconnect', async ({ page, context }) => {
    const description = `E2E offline ${Date.now()}`;

    await signIn(page, DRIVER);
    await ensureNoOpenTrip(page);
    await startTrip(page);
    await expectSynced(page);

    await context.setOffline(true);
    // Fixed by the driver, so it is resolved on arrival and leaves nothing open.
    await reportIssue(page, { severity: 'minor', category: 'Body', description, fixedCost: '10' });
    await page.getByTestId('driver-action-outbox').click();
    const item = page.locator('[data-testid="outbox-item"][data-kind="issue"]').first();
    await expect(item).toHaveAttribute('data-state', 'pending');
    await expect(item.getByTestId('outbox-state')).toHaveText('Saved on phone');

    await context.setOffline(false);
    await expect(item).toHaveAttribute('data-state', 'synced', { timeout: 15_000 });
    await expect(item.getByTestId('outbox-state')).toHaveText('Synced');

    await page.getByTestId('driver-back').click();
    await page.getByTestId('driver-action-history').click();
    await expect(page.getByTestId('my-issue-row').filter({ hasText: description })).toHaveCount(1, {
      timeout: 15_000,
    });

    await ensureNoOpenTrip(page);
  });

  test('AC-15: console create and resolve; the owner reads but cannot act', async ({ browser }) => {
    const description = `E2E console ${Date.now()}`;

    const fm = await consolePage(browser, MANAGER);
    await fm.goto('/app/issues');
    await fm.getByTestId('issue-new').click();
    await fm.waitForURL(/\/app\/issues\/new$/);
    await fm.getByTestId('new-issue-vehicle').click();
    await fm.getByRole('option').first().click();
    await fm.getByTestId('new-issue-category').click();
    await fm.getByRole('option', { name: 'Electrical', exact: true }).click();
    await fm.getByTestId('new-issue-severity').click();
    await fm.getByRole('option', { name: 'Minor', exact: true }).click();
    await fm.getByTestId('new-issue-description').fill(description);
    await fm.getByTestId('new-issue-save').click();
    await fm.waitForURL(/\/app\/issues\/[0-9a-f-]{36}$/);
    const issueUrl = fm.url();
    await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'reported');

    await fm.goto('/app/issues');
    const reported = fm.locator('[data-testid="issue-column"][data-status="reported"]');
    await expect(reported.getByTestId('issue-card').filter({ hasText: description })).toHaveCount(1);

    const owner = await consolePage(browser, OWNER);
    await owner.goto(issueUrl);
    await expect(owner.getByTestId('issue-detail')).toBeVisible();
    await expect(owner.locator('[data-testid^="issue-action-"]')).toHaveCount(0);
    await expect(owner.getByTestId('issue-log-repair')).toHaveCount(0);
    await owner.goto('/app/issues');
    await expect(owner.getByTestId('issue-new')).toHaveCount(0);
    await owner.goto('/app/issues/new');
    await expect(owner).not.toHaveURL(/\/app\/issues\/new$/);
    await owner.context().close();

    await fm.goto(issueUrl);
    await fm.getByTestId('issue-action-resolved').click();
    await expect(fm.getByTestId('issue-status')).toHaveAttribute('data-status', 'resolved');
    await fm.context().close();
  });
});
