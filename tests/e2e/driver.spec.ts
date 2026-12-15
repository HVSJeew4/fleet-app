import { test, expect, type Page } from '@playwright/test';

/**
 * Driver trips, online and offline.
 *
 * Change 005-driver-trips-offline / T8. Spec AC-12 … AC-16.
 *
 * Runs against the real project as Demo Driver D (driver4). The seed leaves
 * every demo driver on an open trip, so each journey first ends whatever trip
 * driver4 has open (spec Notes): the run is repeatable and deletes nothing.
 * Each journey adds one closed trip with exact figures, so the history row it
 * checks is worked out by hand: 450 km on 200 L is 44.44 L/100 km.
 *
 *     DEMO_PASSWORD='...' npx playwright test driver --project=driver
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const DRIVER = 'driver4@demo.invalid';
const MANAGER = 'manager@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the driver journeys against a seeded project.'
);

test.skip(({ isMobile }) => !isMobile, 'Driver journeys run on the phone project.');

// Every journey changes driver4's trips, so they must not overlap.
test.describe.configure({ mode: 'serial' });

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

async function expectSynced(page: Page, timeout = 15_000): Promise<void> {
  await expect(page.getByTestId('sync-badge')).toHaveAttribute('data-unsent', '0', { timeout });
}

function digits(text: string | null): number {
  return Number((text ?? '').replace(/[^0-9]/g, ''));
}

/** End driver4's open trip, if any, 10 km after its start. */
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

/** Start on the first offered vehicle; return its registration and start odometer. */
async function startTrip(
  page: Page,
  opts: { brakesNotOk?: boolean } = {}
): Promise<{ registration: string; startKm: number }> {
  await page.getByTestId('driver-action-start').click();
  await page.getByTestId('start-vehicle').click();
  const option = page.getByRole('option').first();
  const registration = ((await option.textContent()) ?? '').split('·')[0]?.trim() ?? '';
  await option.click();

  const startKm = Number(await page.getByTestId('start-odometer').inputValue());
  expect(startKm).toBeGreaterThan(0);
  await page.getByTestId('start-fuel').fill('500');

  for (const item of ['tyres', 'lights', 'oil', 'brakes', 'warning_lights']) {
    const notOk = item === 'brakes' && opts.brakesNotOk === true;
    await page.getByTestId(`check-${item}-${notOk ? 'not_ok' : 'ok'}`).click();
  }
  if (opts.brakesNotOk === true) {
    await page.getByTestId('check-brakes-comment').fill('E2E: soft pedal');
  }

  await page.getByTestId('start-save').click();
  await expect(page.getByTestId('driver-trip-registration')).toHaveText(registration);
  return { registration, startKm };
}

async function refuelAndEnd(page: Page, startKm: number): Promise<void> {
  await page.getByTestId('driver-action-refuel').click();
  await page.getByTestId('refuel-litres').fill('200');
  await page.getByTestId('refuel-cost').fill('340');
  await page.getByTestId('refuel-odometer').fill(String(startKm + 200));
  await page.getByTestId('refuel-location').fill('E2E Bologna');
  await page.getByTestId('refuel-save').click();
  await expect(page.getByTestId('driver-home')).toBeVisible();

  await page.getByTestId('driver-action-end').click();
  await page.getByTestId('end-odometer').fill(String(startKm + 450));
  await expect(page.getByTestId('end-distance')).toContainText('450');
  await page.getByTestId('end-fuel').fill('300');
  await page.getByTestId('end-remarks').fill('E2E journey');
  await page.getByTestId('end-save').click();
  await expect(page.getByTestId('driver-home')).toBeVisible();
}

async function expectTopHistoryRow(page: Page): Promise<void> {
  await page.getByTestId('driver-action-history').click();
  const top = page.getByTestId('history-row').first();
  await expect(top.getByTestId('history-distance')).toContainText('450', { timeout: 15_000 });
  await expect(top.getByTestId('history-litres')).toContainText('200');
  await expect(top.getByTestId('history-l100')).toHaveText('44.44');
}

test.describe('driver trips', () => {
  test('AC-12, AC-14, AC-15: online start with a Not OK check, refuel, end', async ({ page, browser }) => {
    await signIn(page, DRIVER);
    await ensureNoOpenTrip(page);

    // AC-14: no open trip.
    await expect(page.getByTestId('driver-action-start')).toBeEnabled();
    await expect(page.getByTestId('driver-action-refuel')).toBeDisabled();
    await expect(page.getByTestId('driver-action-end')).toBeDisabled();

    const { registration, startKm } = await startTrip(page, { brakesNotOk: true });
    await expectSynced(page);

    // AC-14: an open trip.
    await expect(page.getByTestId('driver-action-start')).toBeDisabled();
    await expect(page.getByTestId('driver-action-refuel')).toBeEnabled();
    await expect(page.getByTestId('driver-action-end')).toBeEnabled();

    await refuelAndEnd(page, startKm);
    await expectSynced(page);
    await expectTopHistoryRow(page);

    // AC-15: the fleet manager sees the Not OK check on the vehicle page.
    const ctx = await browser.newContext();
    const manager = await ctx.newPage();
    await signIn(manager, MANAGER);
    await manager.goto('/app/vehicles');
    await manager.getByLabel(/search/i).fill(registration);
    await manager.getByRole('link', { name: registration, exact: true }).click();
    await manager.waitForURL(/\/app\/vehicles\/[0-9a-f-]{36}/);
    await expect(manager.getByTestId('trip-checks-not-ok').first()).toHaveText('1 Not OK');
    await expect(manager.getByTestId('trip-checks-not-ok').first()).toHaveAttribute('title', 'brakes');
    await ctx.close();
  });

  test('AC-13: offline start, refuel and end sync after reconnecting', async ({ page, context }) => {
    await signIn(page, DRIVER);
    await ensureNoOpenTrip(page);

    await context.setOffline(true);

    const { registration, startKm } = await startTrip(page);
    // The start is only on the phone, yet Home treats the trip as open.
    await expect(page.getByTestId('driver-action-end')).toBeEnabled();
    await expect(page.getByTestId('driver-trip-registration')).toHaveText(registration);

    await refuelAndEnd(page, startKm);
    await expect(page.getByTestId('driver-action-end')).toBeDisabled();
    await expect(page.getByTestId('sync-badge')).toHaveAttribute('data-unsent', '3');

    await page.getByTestId('driver-action-outbox').click();
    const items = page.getByTestId('outbox-item');
    await expect(items).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      await expect(items.nth(i)).toHaveAttribute('data-state', 'pending');
    }

    await context.setOffline(false);
    // The `online` event triggers the sync (FR-10).
    for (let i = 0; i < 3; i += 1) {
      await expect(items.nth(i)).toHaveAttribute('data-state', 'synced', { timeout: 15_000 });
    }

    await page.getByTestId('driver-back').click();
    await expectTopHistoryRow(page);
  });

  test('AC-16: the app manifest is served and linked', async ({ page, request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as { start_url?: string; display?: string };
    expect(manifest.start_url).toBe('/driver');
    expect(manifest.display).toBe('standalone');

    await signIn(page, DRIVER);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  });
});
