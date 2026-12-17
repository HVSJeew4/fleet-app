import { test, expect, type Page } from '@playwright/test';

/**
 * Maintenance records and their effect on stock.
 *
 * Change 004-maintenance-records / T7. Spec AC-14 … AC-17.
 *
 * Runs against the real project. Each run creates one `E2E-` part with
 * opening stock 10, so every stock figure below is exact. The maintenance
 * record AC-14 creates is deleted at the end of the same test, which returns
 * the part to 10 and leaves no maintenance row behind.
 *
 *     DEMO_PASSWORD='...' npx playwright test maintenance
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the maintenance journeys against a seeded project.'
);

test.skip(({ isMobile }) => isMobile, 'Console journeys run on desktop.');

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** Create a part with opening stock 10; return its part number and URL. */
async function createPart(page: Page): Promise<{ partNo: string; url: string }> {
  const partNo = `E2E-${Date.now()}`;

  await page.goto('/app/parts/new');
  await page.getByLabel('Part name').fill(`E2E part ${partNo}`);
  await page.getByLabel('Part number').fill(partNo);
  await page.getByRole('combobox', { name: 'Category' }).click();
  await page.getByRole('option', { name: 'Engine' }).click();
  await page.getByLabel('Unit', { exact: true }).fill('pcs');
  await page.getByLabel('Unit cost (EUR)').fill('10');
  await page.getByLabel('Minimum stock').fill('0');
  await page.getByLabel('Opening stock').fill('10');
  await page.getByRole('button', { name: 'Save part' }).click();

  await page.waitForURL(/\/app\/parts\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('part-stock')).toHaveText('10');
  return { partNo, url: page.url() };
}

/**
 * The part page shows `qty`. Change 010 / T10 (design D11): waits on the
 * figure itself, reloading until the save has landed, not on page timing.
 */
async function expectStock(page: Page, partUrl: string, qty: string): Promise<void> {
  await expect
    .poll(
      async () => {
        await page.goto(partUrl);
        return (await page.getByTestId('part-stock').textContent())?.trim();
      },
      { timeout: 30_000, intervals: [500, 1_000, 2_000] }
    )
    .toBe(qty);
}

/** Set the quantity of the first parts line on the open form. */
async function setFirstLineQuantity(page: Page, qty: string): Promise<void> {
  const quantity = page.getByTestId('maintenance-line').first().getByTestId('maintenance-line-quantity');
  await quantity.fill(qty);
}

test.describe('fleet manager', () => {
  // A dozen server round trips; a slow full run needs more than the default.
  test.describe.configure({ timeout: 180_000 });

  test.beforeEach(async ({ page }) => {
    await signIn(page, MANAGER);
  });

  test('AC-14 + AC-17: log a repair using 2, edit to 1, delete; stock follows each step', async ({ page }) => {
    const part = await createPart(page);

    // Start from a vehicle page, as the Fleet Manager would.
    await page.goto('/app/vehicles');
    await page.locator('tbody a').first().click();
    await page.waitForURL(/\/app\/vehicles\/[0-9a-f-]{36}$/);
    await page.getByTestId('vehicle-log-maintenance').click();
    await page.waitForURL(/\/app\/maintenance\/new\?vehicle=[0-9a-f-]{36}$/);

    await page.getByRole('combobox', { name: 'Type', exact: true }).click();
    await page.getByRole('option', { name: 'Repair' }).click();
    await page.getByRole('combobox', { name: 'Category' }).click();
    await page.getByRole('option', { name: 'Engine' }).click();
    await page.getByLabel('Odometer (km)').fill('100000');
    await page.getByLabel('Work done').fill(`E2E repair with ${part.partNo}`);
    await page.getByLabel('Labour cost (EUR)').fill('50');

    await page.getByTestId('maintenance-line-add').click();
    const line = page.getByTestId('maintenance-line').first();
    await line.getByTestId('maintenance-line-part').click();
    await page.getByRole('option', { name: new RegExp(part.partNo) }).click();
    await setFirstLineQuantity(page, '2');

    await page.getByTestId('maintenance-save').click();
    await page.waitForURL(/\/app\/maintenance\/[0-9a-f-]{36}$/);
    const recordUrl = page.url();

    await expect(page.getByTestId('maintenance-line-row')).toHaveCount(1);
    await expectStock(page, part.url, '8');

    // AC-17: the movement history names who made the movement.
    const author = page.getByTestId('movement-author').first();
    await expect(author).toHaveText(/^by .+/);
    await expect(author).not.toHaveText(/Unknown/);

    // Edit the line from 2 to 1: one unit comes back.
    await page.goto(recordUrl);
    await page.getByTestId('maintenance-edit').click();
    await page.waitForURL(/\/app\/maintenance\/[0-9a-f-]{36}\/edit$/);
    await setFirstLineQuantity(page, '1');
    await page.getByTestId('maintenance-save').click();
    await page.waitForURL(/\/app\/maintenance\/[0-9a-f-]{36}$/);
    await expectStock(page, part.url, '9');

    // Delete the record: stock returns to where it started.
    await page.goto(recordUrl);
    await page.getByTestId('maintenance-delete').click();
    await page.getByTestId('maintenance-delete-confirm').click();
    await page.waitForURL(/\/app\/maintenance$/);
    await expectStock(page, part.url, '10');

    // The history keeps every movement: opening, out 2, in 2 + out 1, in 1.
    await expect(page.locator('[data-movement-source="reversal"]')).toHaveCount(2);
  });

  test('AC-15: filtering by type "service" shows only services, and the count matches', async ({ page }) => {
    await page.goto('/app/maintenance');
    await page.getByRole('combobox', { name: 'Type', exact: true }).click();
    await page.getByRole('option', { name: 'Service' }).click();
    await expect(page).toHaveURL(/[?&]type=service/);

    // Change 010 / T10: the URL changes before the filtered list arrives, so
    // count only once the repairs are gone from the table.
    const repairs = page.locator('[data-testid="maintenance-row"][data-record-type="repair"]');
    await expect(repairs).toHaveCount(0, { timeout: 30_000 });
    const rows = page.getByTestId('maintenance-row');
    await expect(rows.first()).toBeVisible();
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    await expect(page.locator('[data-testid="maintenance-row"][data-record-type="service"]')).toHaveCount(n);
    await expect(page.getByTestId('maintenance-count')).toHaveText(new RegExp(`^${n} / \\d+$`));
  });
});

test('AC-16: the owner reads maintenance but gets no write controls', async ({ page }) => {
  await signIn(page, OWNER);

  await page.goto('/app/maintenance');
  await expect(page.getByTestId('maintenance-row').first()).toBeVisible();
  await expect(page.getByTestId('maintenance-new')).toHaveCount(0);

  await page.getByTestId('maintenance-row').first().getByRole('link').first().click();
  await page.waitForURL(/\/app\/maintenance\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('maintenance-detail')).toBeVisible();
  await expect(page.getByTestId('maintenance-edit')).toHaveCount(0);
  await expect(page.getByTestId('maintenance-delete')).toHaveCount(0);

  await page.goto('/app/maintenance/new');
  await expect(page).not.toHaveURL(/\/app\/maintenance\/new$/);
});
