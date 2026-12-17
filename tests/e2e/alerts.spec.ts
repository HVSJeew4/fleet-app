import { test, expect, type Page } from '@playwright/test';

/**
 * Alerts inbox, Services section, and settings for rules and thresholds.
 *
 * Change 007-service-rules-alerts / T7. Spec AC-12 … AC-15.
 *
 * Runs against the real project. What it leaves behind (design, Risks):
 * - two acknowledged alerts per run (acknowledging is not a deletion, and
 *   the next escalation re-raises them);
 * - the vehicle rule `e2e_check` on DEMO-004, deactivated at the end and
 *   reactivated by the next run, never duplicated.
 * The threshold it edits is put back.
 *
 *     DEMO_PASSWORD='...' npx playwright test alerts --project=console
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const EDITOR = 'editor@demo.invalid';
const RULE = 'e2e_check';
const RULE_VEHICLE = 'DEMO-004';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the alerts journeys against a seeded project.'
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

/** "Showing 50 of 213." -> 213 */
async function inboxTotal(page: Page): Promise<number> {
  const text = (await page.getByTestId('alerts-total').textContent()) ?? '';
  const match = /of (\d+)/.exec(text);
  return match === null ? NaN : Number(match[1]);
}

// Change 010, verify finding 1 (AC-11). Read-only: it acknowledges nothing.
test('AC-11 (010): service and document alerts read as labels, not keys', async ({ page }) => {
  await signIn(page, MANAGER);
  for (const type of ['service_due', 'document_expiry']) {
    await page.goto(`/app/alerts?type=${type}&ack=all`);
    const rows = page.getByTestId('alert-row');
    await expect(rows.first()).toBeVisible();
    const titles = await rows.locator('.font-medium').allTextContents();
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) {
      expect(title, `${type} title`).not.toContain('_');
      expect(title.charAt(0), `${type} title`).toMatch(/[A-Z]/);
    }
  }
});

test('AC-12: the fleet manager filters the inbox and acknowledges an alert', async ({ page }) => {
  await signIn(page, MANAGER);

  await expect(page.getByTestId('alert-bell-count')).toBeVisible();
  await page.getByTestId('alert-bell').click();
  await page.waitForURL(/\/app\/alerts$/);
  await expect(page.getByTestId('alerts-last-checked')).not.toContainText('Not checked yet');

  const before = await inboxTotal(page);
  // The bell counts the same rows as the default inbox (FR-12), capped at 99+.
  await expect(page.getByTestId('alert-bell-count')).toHaveText(before > 99 ? '99+' : String(before));

  // FR-8: page size 50, with a way past it.
  if (before > 50) {
    await page.getByTestId('alerts-next').click();
    await page.waitForURL(/page=2/);
    await expect(page.getByTestId('alerts-total')).toContainText(`Showing 51–`);
    await page.getByTestId('alerts-prev').click();
    await page.waitForURL(/\/app\/alerts$/);
  }

  await page.getByTestId('alert-filter-level').click();
  await page.getByRole('option', { name: 'Upcoming' }).click();
  await page.waitForURL(/level=upcoming/);
  const rows = page.getByTestId('alert-row');
  await expect(rows.first()).toBeVisible();
  await expect(rows.first()).toContainText('Upcoming');

  const id = await rows.first().getAttribute('data-alert-id');
  expect(id).not.toBeNull();
  await page.getByTestId(`alert-ack-${id}`).click();
  await expect(page.locator(`[data-alert-id="${id}"]`)).toHaveCount(0);

  // It is still open, just acknowledged: "All open" shows who did it.
  await page.goto(`/app/alerts?level=upcoming&ack=all`);
  await expect(page.locator(`[data-alert-id="${id}"]`)).toContainText('Demo Manager');

  await page.goto('/app/alerts');
  expect(await inboxTotal(page)).toBe(before - 1);
});

test('AC-15: the vehicle page shows Services and acknowledges an alert', async ({ page }) => {
  await signIn(page, MANAGER);

  await page.goto('/app/alerts');
  const row = page.getByTestId('alert-row').filter({ has: page.locator('a[href^="/app/vehicles/"]') }).first();
  const id = await row.getAttribute('data-alert-id');
  const vehicleHref = await row.locator('a[href^="/app/vehicles/"]').last().getAttribute('href');
  expect(id).not.toBeNull();
  expect(vehicleHref).not.toBeNull();

  await page.goto(vehicleHref as string);
  await expect(page.getByTestId('services-table')).toBeVisible();
  await expect(page.getByTestId('service-row').first()).toBeVisible();

  const alertRow = page.locator(`[data-testid="vehicle-alert-row"][data-alert-id="${id}"]`);
  await expect(alertRow).toBeVisible({ timeout: 30_000 });
  await alertRow.getByTestId(`alert-ack-${id}`).click();
  // Change 010 / T10 (design D11): wait on the acknowledged state, which
  // arrives after the action and the page's revalidation, however slow.
  await expect(alertRow.getByTestId(`alert-ack-${id}`)).toHaveCount(0, { timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId(`alert-ack-${id}`)).toHaveCount(0);
});

test('AC-13: a vehicle rule shows on that vehicle, and deactivating removes it', async ({ page }) => {
  await signIn(page, MANAGER);
  await page.goto('/app/settings');

  const existing = page.locator(`[data-testid="rule-row"][data-service="${RULE}"]`);
  if ((await existing.count()) > 0) {
    // A previous run left it deactivated: reactivate it rather than duplicate it.
    await existing.getByRole('link', { name: 'Edit' }).click();
    await page.waitForURL(/\/app\/settings\/rules\/[0-9a-f-]{36}$/);
    await page.getByTestId('rule-active').check();
  } else {
    await page.getByTestId('rule-add').click();
    await page.waitForURL(/\/app\/settings\/rules\/new$/);
    await page.getByTestId('rule-scope').click();
    await page.getByRole('option', { name: 'One vehicle' }).click();
    await page.getByTestId('rule-vehicle').click();
    await page.getByRole('option', { name: RULE_VEHICLE, exact: true }).click();
    await page.getByTestId('rule-service-type').fill(RULE);
    await page.getByTestId('rule-interval-km').fill('500000');
  }
  await page.getByTestId('rule-save').click();
  await page.waitForURL(/\/app\/settings$/);
  await expect(existing).toContainText('Active');
  await expect(existing).toContainText(RULE_VEHICLE);

  // The vehicle's Services section, via the vehicles list.
  await page.goto('/app/vehicles');
  await page.getByRole('link', { name: RULE_VEHICLE, exact: true }).first().click();
  await page.waitForURL(/\/app\/vehicles\/[0-9a-f-]{36}$/);
  const vehicleUrl = page.url();
  const serviceRow = page.locator(`[data-testid="service-row"][data-service="${RULE}"]`);
  await expect(serviceRow).toBeVisible();
  await expect(serviceRow).toContainText(/OK|Upcoming|Due|Overdue/);

  // Deactivate it.
  await page.goto('/app/settings');
  await existing.getByRole('link', { name: 'Edit' }).click();
  await page.waitForURL(/\/app\/settings\/rules\/[0-9a-f-]{36}$/);
  await page.getByTestId('rule-active').uncheck();
  await page.getByTestId('rule-save').click();
  await page.waitForURL(/\/app\/settings$/);
  await expect(existing).toContainText('Inactive');

  await page.goto(vehicleUrl);
  await expect(page.getByTestId('services-table')).toBeVisible();
  await expect(serviceRow).toHaveCount(0);
});

test('AC-14: the fleet manager edits a threshold; the owner reads; the editor is kept out', async ({
  browser,
}) => {
  const manager = await (await browser.newContext()).newPage();
  await signIn(manager, MANAGER);
  await manager.goto('/app/settings');

  const field = manager.getByTestId('threshold-staleTripDays');
  const original = await field.inputValue();
  const changed = String(Number(original) + 1);

  await field.fill(changed);
  await manager.getByTestId('thresholds-save').click();
  await expect(manager.getByTestId('thresholds-saved')).toHaveText('Thresholds saved.');
  await manager.reload();
  await expect(manager.getByTestId('threshold-staleTripDays')).toHaveValue(changed);

  // Put it back.
  await manager.getByTestId('threshold-staleTripDays').fill(original);
  await manager.getByTestId('thresholds-save').click();
  await expect(manager.getByTestId('thresholds-saved')).toHaveText('Thresholds saved.');

  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, OWNER);
  await owner.goto('/app/settings');
  await expect(owner.getByTestId('settings-read-only')).toBeVisible();
  await expect(owner.getByTestId('rule-row').first()).toBeVisible();
  await expect(owner.getByTestId('rule-add')).toHaveCount(0);
  await expect(owner.getByTestId('thresholds-save')).toHaveCount(0);
  await expect(owner.getByTestId('threshold-upcomingKm')).toHaveAttribute('readonly', '');

  const editor = await (await browser.newContext()).newPage();
  await signIn(editor, EDITOR);
  await editor.goto('/app/settings');
  await editor.waitForURL(/\/app\/dashboard$/);
});
