import { test, expect, type Page } from '@playwright/test';

/**
 * Fleet dashboard and vehicle report.
 *
 * Change 008-dashboards-reports / T7. Spec AC-11 … AC-14.
 *
 * Read-only: nothing here writes, so the live project is unchanged by a run.
 *
 *     DEMO_PASSWORD='...' npx playwright test dashboard --project=console
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const DRIVER = 'driver1@demo.invalid';
const REPORT_VEHICLE = 'DEMO-003';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the dashboard journeys against a seeded project.',
);
test.skip(({ isMobile }) => isMobile, 'Console journeys run on desktop.');
test.setTimeout(120_000);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** Today in Rome, as the server computes it. */
function romeToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
}

test('AC-11: the owner reads the dashboard and opens the top problem vehicle', async ({
  page,
}) => {
  await signIn(page, OWNER);
  await page.goto('/app/dashboard');

  await expect(page.getByTestId('dashboard-failed')).toHaveCount(0);
  await expect(page.getByTestId('kpi-vehicles')).toContainText('Active');
  await expect(page.getByTestId('kpi-maintenance-cost')).toContainText(/€\d/);
  await expect(page.getByTestId('kpi-distance')).toContainText(/\d km/);

  const costChart = page.getByTestId('chart-cost-per-vehicle');
  await expect(costChart).toBeVisible();
  await expect(costChart.locator('.recharts-bar-rectangle').first()).toBeVisible();

  // Journey 4: the top problem truck, then its page.
  const top = page.getByTestId('problem-vehicle-link').first();
  const registration = ((await top.textContent()) ?? '').trim();
  expect(registration).not.toBe('');
  await top.click();
  await page.waitForURL(/\/app\/reports\/vehicles\/[0-9a-f-]{36}\?from=/);
  await expect(page.getByTestId('report-title')).toContainText(registration);
});

test('AC-12: a preset rewrites the URL and the label; a vehicle filter shows the one-vehicle note', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/dashboard');
  await expect(page.getByTestId('range-label')).toContainText('Last 12 months');

  const today = romeToday();
  await page.getByTestId('range-preset-this_month').click();
  await page.waitForURL(new RegExp(`from=${today.slice(0, 8)}01&to=${today}`));
  await expect(page.getByTestId('range-label')).toContainText('This month');
  await expect(page.getByTestId('range-preset-this_month')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByTestId('range-vehicle').click();
  await page.getByRole('option', { name: REPORT_VEHICLE, exact: true }).click();
  await page.waitForURL(/vehicle=[0-9a-f-]{36}/);
  await expect(page.getByTestId('one-vehicle-note')).toContainText(REPORT_VEHICLE);
  await expect(page.getByTestId('chart-cost-per-vehicle')).toHaveCount(0);
  // The preset survives the vehicle change.
  await expect(page.getByTestId('range-label')).toContainText('This month');
});

test('AC-13: the vehicle report shows totals, services, documents, events and Print', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/reports');

  await page.getByTestId('report-vehicle').click();
  await page.getByRole('option', { name: REPORT_VEHICLE, exact: true }).click();
  await page.getByTestId('report-open').click();
  await page.waitForURL(/\/app\/reports\/vehicles\/[0-9a-f-]{36}$/);

  await expect(page.getByTestId('report-title')).toContainText(REPORT_VEHICLE);
  await expect(page.getByTestId('report-totals')).toContainText('Fleet average');
  await expect(page.getByText('Services', { exact: true })).toBeVisible();
  await expect(page.getByTestId('report-documents')).toBeVisible();
  expect(await page.getByTestId('timeline-row').count()).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible();
});

test('AC-14: Maintenance, Parts and Reports are live in the nav; a driver is sent to /driver', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/dashboard');
  // The desktop sidebar is the first nav labelled Main (the second is the phone bar).
  const sidebar = page.getByRole('navigation', { name: 'Main' }).first();
  for (const [name, href] of [
    ['Maintenance', '/app/maintenance'],
    ['Parts and stock', '/app/parts'],
    ['Reports', '/app/reports'],
    // Change 010 / T9, spec AC-12: nothing is "soon" any more.
    ['Trips and fuel', '/app/reports/trips'],
    ['Users', '/app/users'],
    ['Import', '/app/import'],
  ] as const) {
    await expect(sidebar.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      href,
    );
  }
  await expect(sidebar.getByText('soon', { exact: true })).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, DRIVER);
  await page.goto('/app/dashboard');
  await expect(page).toHaveURL(/\/driver$/);
});
