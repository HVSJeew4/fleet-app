import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { test, expect, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';

/**
 * One-time Excel import.
 *
 * Change 010-excel-import-demo-polish / T7. Spec FR-20, AC-9.
 *
 * Tests tagged @dry only check files (fn_import dry run): nothing persists.
 * The @write journey imports the sample under a unique SAMPLE-<hex>- prefix,
 * then undoes it as the Owner through the product's own undo; afterAll undoes
 * any run it left behind. It writes to the live project, so run it only with
 * the developer's go-ahead:
 *
 *     DEMO_PASSWORD='...' npx playwright test import --project=console --grep @dry
 *     DEMO_PASSWORD='...' npx playwright test import --project=console
 *
 * Without DEMO_PASSWORD the file skips. A skipped run is NOT a pass.
 */

const PASSWORD = process.env.DEMO_PASSWORD;
const MANAGER = 'manager@demo.invalid';
const OWNER = 'owner@demo.invalid';
const EDITOR = 'editor@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the import journeys.',
);
test.skip(({ isMobile }) => isMobile, 'Console journeys run on desktop.');
test.setTimeout(120_000);

const SAMPLE = join(process.cwd(), 'docs/samples/import-sample.xlsx');

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** The committed sample with every "SAMPLE-" text replaced by `prefix`. */
async function sampleFile(prefix: string, name: string): Promise<string> {
  const book = XLSX.read(await readFile(SAMPLE), { type: 'buffer' });
  for (const sheetName of book.SheetNames) {
    const ws = book.Sheets[sheetName];
    if (ws === undefined) continue;
    for (const [addr, cell] of Object.entries(ws)) {
      if (addr.startsWith('!')) continue;
      const c = cell as XLSX.CellObject;
      if (c.t === 's' && typeof c.v === 'string' && c.v.startsWith('SAMPLE-')) {
        c.v = prefix + c.v.slice('SAMPLE-'.length);
        delete c.w;
      }
    }
  }
  const path = join(await mkdtemp(join(tmpdir(), 'fleet-import-')), name);
  await writeFile(path, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  return path;
}

async function check(page: Page, path: string): Promise<void> {
  await page.getByTestId('import-file').setInputFiles(path);
  await page.getByTestId('import-check').click();
  await expect(
    page.getByTestId('import-preview').or(page.getByTestId('import-error')),
  ).toBeVisible({
    timeout: 60_000,
  });
}

async function expectSampleCounts(page: Page): Promise<void> {
  await expect(page.getByTestId('import-new-vehicles').first()).toHaveText('3');
  await expect(page.getByTestId('import-new-documents').first()).toHaveText('4');
  await expect(page.getByTestId('import-new-maintenance').first()).toHaveText('6');
  await expect(page.getByTestId('import-new-parts').first()).toHaveText('2');
}

test.describe('import @dry', () => {
  test('the Fleet Manager downloads the template', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/import');
    const download = page.waitForEvent('download');
    await page.getByTestId('import-template').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('fleet-import-template.xlsx');
    const book = XLSX.read(await readFile(await file.path()), { type: 'buffer' });
    expect(book.SheetNames).toEqual([
      'Instructions',
      'Vehicles',
      'Parts',
      'Documents',
      'Maintenance',
    ]);
  });

  test('checking the sample finds no problems and saves nothing', async ({ page }) => {
    const hex = randomBytes(3).toString('hex');
    const path = await sampleFile(`SAMPLE-${hex}-`, `fleet-dry-${hex}.xlsx`);
    await signIn(page, MANAGER);
    await page.goto('/app/import');
    await check(page, path);

    await expect(page.getByTestId('import-ready')).toBeVisible();
    await expectSampleCounts(page);
    // The deliberately existing part is skipped, with a warning.
    await expect(page.getByTestId('import-warnings')).toContainText('already exists');
    await expect(page.getByTestId('import-run')).toBeEnabled();
    // A dry run leaves no run behind.
    await expect(page.locator(`[data-file="fleet-dry-${hex}.xlsx"]`)).toHaveCount(0);
  });

  test('history for a vehicle not in the file is refused in the workbook’s words', async ({
    page,
  }) => {
    const docs = XLSX.utils.aoa_to_sheet([
      [
        'Registration',
        'Document type',
        'Provider',
        'Reference',
        'Issue date',
        'Expiry date',
        'Notes',
      ],
      ['NOT-IN-FILE-1', 'Insurance', null, null, null, null, null],
    ]);
    const vehicles = XLSX.utils.aoa_to_sheet([
      [
        'Registration',
        'Make',
        'Model',
        'Vehicle type',
        'Fuel type',
        'Year',
        'VIN',
        'Engine number',
        'Tank capacity (l)',
        'Purchase date',
        'Odometer (km)',
        'Notes',
      ],
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, vehicles, 'Vehicles');
    XLSX.utils.book_append_sheet(book, docs, 'Documents');
    const path = join(await mkdtemp(join(tmpdir(), 'fleet-import-')), 'bad.xlsx');
    await writeFile(
      path,
      XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer,
    );

    await signIn(page, MANAGER);
    await page.goto('/app/import');
    await check(page, path);
    await expect(page.getByTestId('import-has-errors')).toBeVisible();
    const errors = page.getByTestId('import-errors');
    await expect(errors).toContainText('Documents');
    await expect(errors).toContainText('Registration');
    await expect(errors).toContainText('not on the Vehicles sheet');
    await expect(page.getByTestId('import-run')).toBeDisabled();
  });

  test('the Editor is kept out', async ({ page }) => {
    await signIn(page, EDITOR);
    await page.goto('/app/import');
    await expect(page).not.toHaveURL(/\/app\/import/);
    const template = await page.request.get('/app/import/template', { maxRedirects: 0 });
    expect(template.headers()['content-type'] ?? '').not.toContain('spreadsheetml');
  });

  test('the Owner sees the runs but no upload', async ({ page }) => {
    await signIn(page, OWNER);
    await page.goto('/app/import');
    await expect(page.getByTestId('import-owner-note')).toBeVisible();
    await expect(page.getByTestId('import-form')).toHaveCount(0);
  });
});

test.describe('import @write', () => {
  test.describe.configure({ mode: 'serial' });

  const hex = randomBytes(3).toString('hex');
  const fileName = `fleet-e2e-${hex}.xlsx`;

  test.afterAll(async ({ browser }) => {
    // Clean-up through the product's own undo, if the journey stopped midway.
    const page = await browser.newPage();
    await signIn(page, OWNER);
    await page.goto('/app/import');
    const row = page.locator(`[data-file="${fileName}"][data-status="imported"]`);
    if ((await row.count()) > 0) {
      await row.getByTestId('import-undo').click();
      await page.getByTestId('import-undo-confirm').click();
      await expect(row).toHaveCount(0, { timeout: 30_000 });
    }
    await page.close();
  });

  test('import the sample, refuse it twice, and undo it as the Owner', async ({
    browser,
  }) => {
    const path = await sampleFile(`SAMPLE-${hex}-`, fileName);

    const fm = await browser.newPage();
    await signIn(fm, MANAGER);
    await fm.goto('/app/import');
    await check(fm, path);
    await expect(fm.getByTestId('import-ready')).toBeVisible();

    // Import asks for the same file again: it is still selected.
    await fm.getByTestId('import-run').click();
    await expect(fm.getByTestId('import-done')).toBeVisible({ timeout: 60_000 });
    await expectSampleCounts(fm);

    // The same file again is now refused: the vehicles exist (EC-6).
    await fm.goto('/app/import');
    await check(fm, path);
    await expect(fm.getByTestId('import-errors')).toContainText('already exists');
    await expect(
      fm.locator(`[data-file="${fileName}"][data-status="imported"]`),
    ).toHaveCount(1);
    await fm.close();

    const owner = await browser.newPage();
    await signIn(owner, OWNER);
    await owner.goto('/app/import');
    const row = owner.locator(`[data-file="${fileName}"]`);
    await row.getByTestId('import-undo').click();
    await owner.getByTestId('import-undo-confirm').click();
    await expect(row).toHaveAttribute('data-status', 'undone', { timeout: 30_000 });
    await owner.close();

    // Everything it created is gone: the same file checks clean again.
    const again = await browser.newPage();
    await signIn(again, MANAGER);
    await again.goto('/app/import');
    await check(again, path);
    await expect(again.getByTestId('import-ready')).toBeVisible();
    await expectSampleCounts(again);
    await again.close();
  });
});
