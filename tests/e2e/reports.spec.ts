import { readFile } from 'node:fs/promises';

import { test, expect, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';

/**
 * List reports and Excel/CSV export.
 *
 * Change 009-list-reports-export / T7. Spec AC-9 … AC-12.
 *
 * Read-only: nothing here writes, so the live project is unchanged by a run.
 *
 *     DEMO_PASSWORD='...' npx playwright test reports --project=console
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const MANAGER = 'manager@demo.invalid';
const EDITOR = 'editor@demo.invalid';
const DRIVER = 'driver1@demo.invalid';
const SLUGS = [
  'maintenance',
  'breakdowns',
  'trips',
  'fuel',
  'parts-usage',
  'expiry',
] as const;

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the report journeys against a seeded project.',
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

/** "Showing 1–50 of 1,454." → 1454 */
async function totalRows(page: Page): Promise<number> {
  const text = (await page.getByTestId('report-showing').textContent()) ?? '';
  const m = /of ([\d,]+)/.exec(text);
  expect(m, `showing text: ${text}`).not.toBeNull();
  return Number((m as RegExpExecArray)[1]?.replace(/,/g, ''));
}

async function headers(page: Page): Promise<string[]> {
  return (await page.getByTestId('report-header').allTextContents()).map((h) => h.trim());
}

/** Minimal RFC 4180 split of one CSV line (enough for the header row). */
function csvCells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

test('AC-9: every report opens from the reports home without an error', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  for (const slug of SLUGS) {
    await page.goto('/app/reports');
    await page.getByTestId(`report-link-${slug}`).click();
    await page.waitForURL(new RegExp(`/app/reports/${slug}(\\?|$)`));
    await expect(page.getByTestId('report-heading')).toBeVisible();
    await expect(page.getByTestId('report-failed')).toHaveCount(0);
    await expect(page.getByTestId('report-showing')).toBeVisible();
  }
});

test('AC-10: a filter rewrites the URL, narrows the rows and keeps the range', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/reports/maintenance');
  const before = await totalRows(page);
  expect(before).toBeGreaterThan(0);

  await page.getByTestId('report-filter-type').click();
  await page.getByRole('option', { name: 'Repair', exact: true }).click();
  await page.waitForURL(/type=repair/);
  expect(page.url()).toMatch(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);

  const after = await totalRows(page);
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThan(before);
  const types = await page
    .getByTestId('report-row')
    .locator('td:nth-child(3)')
    .allTextContents();
  expect(new Set(types.map((t) => t.trim()))).toEqual(new Set(['Repair']));

  // The export follows the filter, not the unfiltered report.
  const lines = await downloadCsv(page);
  expect(lines.length).toBe(after + 2);
});

// Change 010 / T7, spec AC-11 (design D7): no raw service type key on screen
// or in the export. Keys look like engine_oil; labels like "Engine oil".
const SERVICE_KEY = /\b[a-z]+(?:_[a-z]+)+\b/;

test('AC-11 (010): service types read as labels, not keys', async ({ page }) => {
  await signIn(page, MANAGER);
  const to = new Date().toISOString().slice(0, 10);
  const from = `${Number(to.slice(0, 4)) - 1}${to.slice(4)}`;
  await page.goto(`/app/reports/maintenance?type=service&from=${from}&to=${to}`);
  expect(await totalRows(page)).toBeGreaterThan(0);

  const table = (await page.getByTestId('report-table').textContent()) ?? '';
  expect(table).not.toMatch(SERVICE_KEY);
  expect(table).toMatch(
    /Engine oil|Brake inspection|Tyre rotation|Annual service|Coolant|Gearbox oil|Air fuel filters/,
  );

  const lines = await downloadCsv(page);
  expect(lines.slice(1).join('\n')).not.toMatch(SERVICE_KEY);

  await page.goto('/app/reports/expiry');
  const expiry = (await page.getByTestId('report-table').textContent()) ?? '';
  expect(expiry).not.toMatch(SERVICE_KEY);
});

/** Click CSV export; return its non-empty lines, BOM stripped. */
async function downloadCsv(page: Page): Promise<string[]> {
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-csv').click(),
  ]);
  const text = await readFile((await csv.path()) as string, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  return text
    .slice(1)
    .split('\r\n')
    .filter((l) => l !== '');
}

test('AC-11b: an export larger than one server page carries every row', async ({
  page,
}) => {
  // PostgREST answers at most 1000 rows per request; the fuel log over the
  // default 12 months is well above that, so this guards the chunked read.
  await signIn(page, MANAGER);
  await page.goto('/app/reports/fuel');
  const total = await totalRows(page);
  expect(total).toBeGreaterThan(1000);
  const lines = await downloadCsv(page);
  expect(lines.length).toBe(total + 2);
});

test('AC-11: CSV and Excel exports carry the page headers and every row', async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await page.goto('/app/reports/maintenance');
  const pageHeaders = await headers(page);
  const total = await totalRows(page);

  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-csv').click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(
    /^fleet-maintenance-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const text = await readFile((await csv.path()) as string, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  const lines = text
    .slice(1)
    .split('\r\n')
    .filter((l) => l !== '');
  expect(csvCells(lines[0] as string)).toEqual(pageHeaders);
  // Header + data rows + one totals row.
  expect(lines.length).toBe(total + 2);
  expect(lines.at(-1)).toMatch(/^Total,/);

  const [xlsx] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-xlsx').click(),
  ]);
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
  const book = XLSX.read(await readFile((await xlsx.path()) as string));
  const sheet = book.Sheets[book.SheetNames[0] as string];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet as XLSX.WorkSheet, {
    header: 1,
  });
  expect(rows[0]).toEqual(pageHeaders);
  expect(rows.length).toBe(total + 2);
});

test('AC-12a: the expiry calendar defaults to the next 90 days, overdue first', async ({
  page,
}) => {
  await signIn(page, MANAGER);
  await page.goto('/app/reports/expiry');
  await expect(page.getByTestId('range-label')).toContainText('Next 90 days');
  await expect(page.getByTestId('range-preset-next_90_days')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const daysLeft = (
    await page.getByTestId('report-row').locator('td:nth-child(2)').allTextContents()
  ).map((t) => Number(t.trim().replace('−', '-')));
  expect(daysLeft.length).toBeGreaterThan(0);
  // Sorted by due date, so anything already overdue (negative) comes first.
  const sorted = [...daysLeft].sort((a, b) => a - b);
  expect(daysLeft).toEqual(sorted);
});

test('AC-12b: a driver cannot open a report or its export', async ({ page }) => {
  await signIn(page, DRIVER);
  await page.goto('/app/reports/maintenance');
  await page.waitForURL(/\/driver$/);

  const res = await page.request.get('/app/reports/maintenance/export?format=csv', {
    maxRedirects: 0,
  });
  expect(res.status()).not.toBe(200);
  expect(res.headers()['content-disposition'] ?? '').not.toContain('attachment');
});
