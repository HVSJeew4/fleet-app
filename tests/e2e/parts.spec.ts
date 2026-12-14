import { test, expect, type Page } from '@playwright/test';

/**
 * Parts and the stock ledger.
 *
 * Change 003-parts-stock-ledger / T9. Spec AC-14 … AC-17.
 *
 * Runs against the real project, like vehicles.spec.ts. Parts cannot be
 * deleted (no RLS policy allows it), so every part created here carries the
 * `E2E-` part-number prefix and a timestamp: recognisable, never colliding,
 * and accepted as demo noise (tasks.md T9).
 *
 *     DEMO_PASSWORD='...' npx playwright test parts
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the parts journeys against a seeded project.'
);

// Desktop only: the console is a laptop and tablet surface (BRD 6).
test.skip(({ isMobile }) => isMobile, 'Console journeys run on desktop.');

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** Create a part with opening stock 5 and land on its detail page. */
async function createPart(page: Page): Promise<string> {
  const partNo = `E2E-${Date.now()}`;

  await page.goto('/app/parts');
  await page.getByTestId('parts-new').click();
  await page.waitForURL(/\/app\/parts\/new$/);

  await page.getByLabel('Part name').fill(`E2E part ${partNo}`);
  await page.getByLabel('Part number').fill(partNo);
  await page.getByRole('combobox', { name: 'Category' }).click();
  await page.getByRole('option', { name: 'Engine' }).click();
  await page.getByLabel('Unit', { exact: true }).fill('pcs');
  await page.getByLabel('Unit cost (EUR)').fill('10');
  await page.getByLabel('Minimum stock').fill('2');
  await page.getByLabel('Opening stock').fill('5');
  await page.getByRole('button', { name: 'Save part' }).click();

  await page.waitForURL(/\/app\/parts\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('part-stock')).toHaveText('5');
  return partNo;
}

test.describe('fleet manager', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, MANAGER);
  });

  test('AC-14: create with opening stock 5, stock in 3, see 8 and two movements', async ({ page }) => {
    await createPart(page);

    await page.getByTestId('part-stock-in').click();
    await page.getByLabel('Quantity received').fill('3');
    await page.getByLabel('Unit cost (EUR)').fill('9.50');
    await page.getByTestId('stock-in-submit').click();

    await expect(page.getByTestId('stock-in-done')).toBeVisible();
    await expect(page.getByTestId('part-stock')).toHaveText('8');

    const rows = page.getByTestId('movement-row');
    await expect(rows).toHaveCount(2);
    await expect(page.locator('[data-movement-source="opening_balance"]')).toHaveCount(1);
    await expect(page.locator('[data-movement-source="stock_in"][data-movement-type="in"]')).toHaveCount(1);
  });

  test('AC-15: stocktake to 3 writes an adjust_out of 2 with the reason', async ({ page }) => {
    await createPart(page);

    await page.getByTestId('part-stocktake').click();
    await expect(page.getByTestId('stocktake-current')).toContainText('5');
    await page.getByLabel('Counted quantity').fill('3');
    await page.getByLabel('Reason').fill('E2E monthly count');
    await page.getByTestId('stocktake-submit').click();

    await expect(page.getByTestId('stocktake-done')).toContainText('-2');
    await expect(page.getByTestId('part-stock')).toHaveText('3');

    const adjust = page.locator('[data-movement-type="adjust_out"][data-movement-source="stocktake"]');
    await expect(adjust).toHaveCount(1);
    await expect(adjust).toContainText('E2E monthly count');
    await expect(adjust).toContainText('2');
  });

  test('AC-15: a matching count records nothing', async ({ page }) => {
    await createPart(page);

    await page.getByTestId('part-stocktake').click();
    await page.getByLabel('Counted quantity').fill('5');
    await page.getByLabel('Reason').fill('E2E recount');
    await page.getByTestId('stocktake-submit').click();

    await expect(page.getByTestId('stocktake-done')).toContainText('nothing recorded');
    await expect(page.getByTestId('movement-row')).toHaveCount(1);
  });

  test('AC-16: low stock only shows parts below their minimum, and the count matches', async ({ page }) => {
    await page.goto('/app/parts');
    await page.getByTestId('parts-low-stock-toggle').click();
    await expect(page.getByTestId('parts-low-stock-toggle')).toHaveAttribute('aria-pressed', 'true');

    const rows = page.getByTestId('parts-row');
    const n = await rows.count();

    // The seed holds DEMO-TYR-315 at 2 against a minimum of 8.
    expect(n).toBeGreaterThan(0);
    await expect(page.getByTestId('parts-row').filter({ hasText: 'DEMO-TYR-315' })).toHaveCount(1);
    await expect(page.getByTestId('parts-count')).toHaveText(new RegExp(`^${n} / \\d+$`));

    // Every row shown is genuinely low: its status is not "In stock".
    for (let i = 0; i < n; i += 1) {
      await expect(rows.nth(i)).not.toContainText(/\bIn stock\b/);
    }
  });
});

test('AC-17: the owner reads parts but gets no write controls', async ({ page }) => {
  await signIn(page, OWNER);

  await page.goto('/app/parts');
  await expect(page.getByTestId('parts-row').first()).toBeVisible();
  await expect(page.getByTestId('parts-new')).toHaveCount(0);

  await page.getByTestId('parts-row').first().getByRole('link').first().click();
  await page.waitForURL(/\/app\/parts\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('part-stock')).toBeVisible();
  await expect(page.getByTestId('part-stock-in')).toHaveCount(0);
  await expect(page.getByTestId('part-stocktake')).toHaveCount(0);
  await expect(page.getByTestId('part-edit')).toHaveCount(0);

  // The write pages send the owner home rather than rendering a form.
  await page.goto('/app/parts/new');
  await expect(page).not.toHaveURL(/\/app\/parts\/new$/);
});
