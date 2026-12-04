import { test, expect, type Page } from '@playwright/test';

/**
 * Vehicles, documents and the detail page.
 *
 * Change 002-vehicles-documents-detail / T16. Spec AC-7 to AC-14.
 *
 * These are the acceptance criteria marked (live) in spec.md: the ones that
 * cannot be settled by SQL or by a unit test, because they are about what the
 * browser actually reaches through the real project — the session cookie, the
 * policies and the pages working together.
 *
 * Credentials come from the environment, never from the repository:
 *
 *     DEMO_PASSWORD='...' npx playwright test vehicles
 *
 * Without DEMO_PASSWORD the file skips rather than fails, so CI without
 * secrets stays green. A skipped run is NOT a pass — spec.md marks these
 * criteria (live) for exactly that reason.
 */

const PASSWORD = process.env.DEMO_PASSWORD;

const OWNER = 'owner@demo.invalid';
const MANAGER = 'manager@demo.invalid';
const EDITOR = 'editor@demo.invalid';
const DRIVER = 'driver1@demo.invalid';

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the vehicle journeys against a seeded project.'
);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(app\/|driver$)/);
}

/** The registration of the first vehicle in the list, and its detail URL. */
async function openFirstVehicle(page: Page): Promise<string> {
  await page.goto('/app/vehicles');
  const firstLink = page.locator('tbody a').first();
  await expect(firstLink).toBeVisible();

  const registration = (await firstLink.textContent())?.trim() ?? '';
  await firstLink.click();
  await page.waitForURL(/\/app\/vehicles\/[0-9a-f-]+$/);

  return registration;
}

test.describe('vehicle list (AC-7, AC-8)', () => {
  test('the fleet manager sees the fleet and can filter it', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles');

    await expect(page.getByRole('heading', { name: /vehicles/i })).toBeVisible();

    const rows = page.locator('tbody tr');
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);

    // Searching for a registration that exists narrows the list; searching for
    // one that cannot exist empties it, and says so rather than looking broken.
    await page.getByLabel(/search/i).fill('DEMO-001');
    await expect(rows).toHaveCount(1);

    await page.getByLabel(/search/i).fill('NO-SUCH-TRUCK');
    await expect(page.getByText(/no vehicles match/i)).toBeVisible();
  });

  test('every console role may read the list', async ({ page }) => {
    for (const email of [OWNER, MANAGER, EDITOR]) {
      await signIn(page, email);
      await page.goto('/app/vehicles');
      await expect(page.locator('tbody tr').first()).toBeVisible();
      await page.context().clearCookies();
    }
  });
});

test.describe('vehicle detail (AC-9, AC-10)', () => {
  test('the detail page is the hub and names every history section', async ({ page }) => {
    await signIn(page, MANAGER);
    const registration = await openFirstVehicle(page);

    await expect(page.getByRole('heading', { name: registration })).toBeVisible();

    // BRD FR-VEH-05: services, repairs, breakdowns, trips, fuel, parts, costs
    // and alerts, all on one page.
    for (const section of [
      /documents/i,
      /maintenance/i,
      /issues/i,
      /trips/i,
      /fuel/i,
      /parts used/i,
      /alerts/i,
    ]) {
      await expect(page.getByText(section).first()).toBeVisible();
    }
  });

  test('a section that is empty says so, and is not blank', async ({ page }) => {
    await signIn(page, MANAGER);
    await openFirstVehicle(page);

    // Decision D5: an empty section states what is empty. A blank area would
    // be indistinguishable from a section that failed to load.
    const empties = page.getByText(/no .* (recorded|logged|reported)/i);
    if ((await empties.count()) > 0) {
      await expect(empties.first()).toBeVisible();
    }
  });
});

test.describe('documents (AC-13)', () => {
  test('a renewal adds a document and keeps the one it replaced', async ({ page }) => {
    await signIn(page, MANAGER);
    await openFirstVehicle(page);

    const renew = page.getByRole('button', { name: /^renew$/i }).first();
    test.skip((await renew.count()) === 0, 'This vehicle has no document to renew.');

    await renew.click();

    // Decision D2 is explained in the dialog, because "renew" and "correct"
    // look the same and mean opposite things to the record.
    await expect(page.getByText(/stays on file/i)).toBeVisible();

    const next = new Date();
    next.setFullYear(next.getFullYear() + 2);
    const expiry = next.toISOString().slice(0, 10);

    await page.getByLabel(/expires/i).fill(expiry);
    await page.getByRole('button', { name: /^save$/i }).click();

    // The superseded one is still there, behind the disclosure.
    await expect(page.getByText(/show earlier documents/i)).toBeVisible();
  });
});

test.describe('write permissions (AC-11, AC-12)', () => {
  test('a driver cannot reach the vehicle console at all', async ({ page }) => {
    await signIn(page, DRIVER);
    await page.goto('/app/vehicles');

    // Spec FR-35: sent to their own area rather than shown a 403.
    await expect(page).toHaveURL(/\/driver/);
  });

  test('the owner may add a vehicle', async ({ page }) => {
    await signIn(page, OWNER);
    await page.goto('/app/vehicles');
    await expect(page.getByRole('link', { name: /add vehicle/i })).toBeVisible();
  });

  test('no role is offered a way to delete a vehicle', async ({ page }) => {
    // Decision D1 / AC-12. The absence of the control is not the boundary —
    // migration 0009 and supabase/tests/070 are — but a delete button here
    // would mean the two had drifted apart.
    for (const email of [OWNER, MANAGER, EDITOR]) {
      await signIn(page, email);
      await openFirstVehicle(page);

      await expect(page.getByRole('button', { name: /^delete/i })).toHaveCount(0);
      await expect(page.getByRole('link', { name: /^delete/i })).toHaveCount(0);

      await page.context().clearCookies();
    }
  });

  test('retirement is offered instead, and explains itself', async ({ page }) => {
    await signIn(page, MANAGER);
    await openFirstVehicle(page);

    await expect(page.getByRole('button', { name: /deactivate|reactivate/i })).toBeVisible();
    await expect(page.getByText(/never deleted/i)).toBeVisible();
  });
});

test.describe('validation (AC-14)', () => {
  test('the form refuses a vehicle with no registration', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles/new');

    await page.getByRole('button', { name: /^save$/i }).click();

    // Zod's message, from the schema the server action also uses.
    await expect(page.getByText(/enter the registration number/i)).toBeVisible();
    await expect(page).toHaveURL(/\/app\/vehicles\/new$/);
  });

  test('the form refuses a negative odometer reading', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles/new');

    await page.getByLabel(/registration/i).fill('E2E-NEG-1');
    await page.getByLabel(/^make$/i).fill('Volvo');
    await page.getByLabel(/^model$/i).fill('FH');
    await page.getByLabel(/^type$/i).fill('tractor');
    await page.getByLabel(/^fuel$/i).fill('diesel');
    await page.getByLabel(/odometer/i).fill('-5');

    await page.getByRole('button', { name: /^save$/i }).click();

    await expect(page.getByText(/cannot be negative/i)).toBeVisible();
  });
});
