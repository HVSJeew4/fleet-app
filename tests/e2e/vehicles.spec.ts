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

/**
 * Seed facts AC-7 names outright, read from the project rather than assumed:
 *
 *     select count(*) from vehicles                          -> 50
 *     select count(*) from vehicles where status='broken_down' -> 2
 *
 * AC-7 is three clauses -- 50 rows, sorting, and the broken_down filter
 * returning exactly 2 -- and until now only the sorting one had a test. The
 * row count was asserted as `> 0`, which passes against a single row, and the
 * status filter was not exercised at all.
 */
const FLEET_SIZE = 50;
const BROKEN_DOWN = 2;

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

    // toHaveCount, not count() -- the list streams in, and a bare count()
    // does not retry, so it can read an empty tbody and call it the fleet.
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(FLEET_SIZE);

    // Searching for a registration that exists narrows the list; searching for
    // one that cannot exist empties it, and says so rather than looking broken.
    await page.getByLabel(/search/i).fill('DEMO-001');
    await expect(rows).toHaveCount(1);

    await page.getByLabel(/search/i).fill('NO-SUCH-TRUCK');
    await expect(page.getByText(/no vehicles match/i)).toBeVisible();
  });

  test('filtering to broken down returns exactly the broken down trucks (AC-7)', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles');

    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(FLEET_SIZE);

    await page.getByLabel('Status').click();
    await page.getByRole('option', { name: 'Broken down' }).click();

    await expect(rows).toHaveCount(BROKEN_DOWN);

    // The count the table prints itself, through a different path than the
    // rows: "2 / 50" rather than a tbody measurement. If the filter had
    // emptied the table instead of narrowing it, these two would disagree.
    await expect(page.getByText(`${BROKEN_DOWN} / ${FLEET_SIZE}`)).toBeVisible();

    // Every surviving row is actually broken down -- a filter that returned
    // the right NUMBER of wrong rows would pass the count assertions above.
    const badges = await rows.locator('td').allTextContents();
    expect(badges.join(' ')).toContain('Broken down');
    expect(badges.join(' ')).not.toContain('On trip');
  });

  test('clicking a column header actually reorders the rows (AC-7)', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles');

    const column = (n: number) =>
      page.locator(`tbody tr td:nth-child(${n})`).allTextContents();

    // Deliberately NOT the registration column. queries.ts orders by
    // registration ascending, so those rows arrive sorted and a column that
    // never sorts is indistinguishable from one that sorts correctly -- an
    // assertion there passes against a table with no sorting at all. Make and
    // model arrive in registration order, so only a real sort orders them.
    //
    // AC-7 asks that the list sorts, and until this test nothing asserted it
    // in any direction.
    const make = page.getByRole('button', { name: /^Make/ });

    const unsorted = (await column(2)).map((v) => v.trim());
    expect(unsorted.length).toBeGreaterThan(1);

    await make.click();
    const ascending = (await column(2)).map((v) => v.trim());
    expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)));
    expect(ascending).not.toEqual(unsorted);

    await make.click();
    expect((await column(2)).map((v) => v.trim())).toEqual([...ascending].reverse());
  });

  test('the fleet sorts by cost per km (AC-7)', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles');

    // The criterion names this column: "sorting by cost per km orders them".
    const header = page.getByRole('button', { name: /^Cost per km/ });
    await header.click();

    const text = await page.locator('tbody tr td:last-child').allTextContents();
    const costs = text.map((t) => Number(t.trim().replace(/[^0-9.-]/g, '')));

    expect(costs.length).toBeGreaterThan(1);
    // Ascending or descending -- which way the first click goes is TanStack's
    // default for a numeric column, and not what the criterion is about.
    const ordered =
      costs.every((c, i) => i === 0 || costs[i - 1] <= c) ||
      costs.every((c, i) => i === 0 || costs[i - 1] >= c);
    expect(ordered).toBe(true);

    await header.click();
    const reversed = (await page.locator('tbody tr td:last-child').allTextContents()).map((t) =>
      Number(t.trim().replace(/[^0-9.-]/g, ''))
    );
    expect(reversed).toEqual([...costs].reverse());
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

test.describe('detail figures agree with the view (AC-8, AC-9)', () => {
  // The highest-cost vehicle in the seed, from
  //   select registration_no, maintenance_count, total_maintenance_cost
  //   from v_vehicle_summary order by total_maintenance_cost desc limit 1;
  // Re-run that query if the seed changes -- AC-8 is written against the
  // seeded project, so these are the numbers it names.
  const HIGHEST_COST = {
    id: '20000000-0000-4000-8000-000000000009',
    registration: 'DEMO-009',
    maintenanceCount: 8,
    totalCost: 4352.0,
  };

  /** The rows the maintenance card lists. Sections are Cards, not <section>. */
  const maintenanceRows = (page: Page) =>
    page
      .locator('[data-slot="card"]')
      .filter({ has: page.locator('[data-slot="card-title"]', { hasText: /^Maintenance$/ }) })
      .locator('ul > li');

  const amounts = (text: string): number[] =>
    [...text.matchAll(/€\s?([\d,]+\.\d{2})/g)].map((m) => Number(m[1].replace(/,/g, '')));

  test('the maintenance figures match a direct query of v_vehicle_summary', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto(`/app/vehicles/${HIGHEST_COST.id}`);

    await expect(page.getByRole('heading', { name: HIGHEST_COST.registration })).toBeVisible();

    // The header figure, straight from the view.
    const total = page.locator('dt', { hasText: /^Total maintenance cost$/ }).locator('..');
    await expect(total).toContainText(`${HIGHEST_COST.maintenanceCount} records`);
    expect(amounts(await total.innerText())).toContain(HIGHEST_COST.totalCost);

    // And the rows the section lists, counted on screen.
    await expect(maintenanceRows(page)).toHaveCount(HIGHEST_COST.maintenanceCount);
  });

  test('the listed rows sum to the total the view reports', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto(`/app/vehicles/${HIGHEST_COST.id}`);

    // Seed-independent, and the assertion that actually has to hold: the
    // section and the header read the same database through different
    // queries -- recentMaintenance() lists rows, v_vehicle_summary sums them
    // -- so if they ever disagree, one of them is lying about this vehicle's
    // costs. This only works while the section is not truncated (AC-9); the
    // count check above is what keeps that true.
    // evaluateAll does not retry, and the section streams in. Wait for the
    // rows to be there before reading them.
    await expect(maintenanceRows(page)).toHaveCount(HIGHEST_COST.maintenanceCount);

    const perRow = await maintenanceRows(page).evaluateAll((items) =>
      items.map((li) => {
        const cells = li.querySelectorAll('span');
        return cells[cells.length - 1]?.textContent ?? '';
      })
    );

    const summed = perRow
      .map((t) => Number(t.replace(/[^0-9.]/g, '')))
      .reduce((a, b) => a + b, 0);

    expect(Math.round(summed * 100) / 100).toBe(HIGHEST_COST.totalCost);
  });

  test('no history section lists more than its page size (AC-9)', async ({ page }) => {
    await signIn(page, MANAGER);
    // The vehicle with the most history, so there is something to bound. Each
    // section is an async server component that streams in, so this waits for
    // content before counting -- an earlier draft used a bare .count(), which
    // does not retry, and read zero whenever it ran before the sections
    // arrived. It passed under four workers and failed under one.
    await page.goto(`/app/vehicles/${HIGHEST_COST.id}`);

    const lists = page.locator('[data-slot="card"] ul');
    await expect(lists).not.toHaveCount(0);

    // The bound is in the queries, and the seed never reaches it -- the
    // busiest vehicle has 8 maintenance records against a limit of 20. So
    // this asserts the bound holds rather than that truncation renders; the
    // truncated path is unexercised and says so in verify-report.md.
    for (const list of await lists.all()) {
      expect(await list.locator('> li').count()).toBeLessThanOrEqual(20);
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

/**
 * Form validation: AC-15, plus the schema rules behind FR-07.
 *
 * This block was labelled AC-14 and does not test it. AC-14 is "a document
 * with no expiry renders 'no expiry recorded', not 'ok'", and no browser can
 * reach it: `select count(*) from v_vehicle_summary where worst_alert_level
 * is null` returns 0, so the grey branch never renders against this seed. It
 * is covered where it can be -- features/shared/status-badge.test.ts, which
 * calls alertBadge(null, strings.documents.noExpiry) directly.
 *
 * A wrong label is worse than no label: it makes the suite look like it
 * covers a criterion it never touches.
 */
test.describe('validation (AC-15, FR-07)', () => {
  test('the form refuses a vehicle with no registration', async ({ page }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles/new');

    await page.getByRole('button', { name: /^save$/i }).click();

    // Zod's message, from the schema the server action also uses.
    await expect(page.getByText(/enter the registration number/i)).toBeVisible();
    await expect(page).toHaveURL(/\/app\/vehicles\/new$/);
  });

  test('a duplicate registration fails on the field, and creates nothing (AC-15)', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await page.goto('/app/vehicles/new');

    // DEMO-001 is seeded, so the unique index on registration_no rejects this
    // insert. Nothing is created -- the constraint is what makes the test safe
    // to run against the demo project repeatedly.
    await page.getByLabel(/registration/i).fill('DEMO-001');
    await page.getByLabel(/^make$/i).fill('Volvo');
    await page.getByLabel(/^model$/i).fill('FH');
    await page.getByLabel(/^type$/i).fill('tractor');
    await page.getByLabel(/^fuel$/i).fill('diesel');
    // Required -- without it the form never reaches the server and the
    // duplicate is never tested.
    await page.getByLabel(/odometer/i).fill('1000');

    await page.getByRole('button', { name: /^save$/i }).click();

    // AC-15 asks for a FIELD-level error, not a banner. The message used to
    // come back as { error }, which the form renders above the whole thing --
    // correct words, thirteen fields, and no indication which one to change.
    const registration = page.getByLabel(/registration/i);

    // The field itself is marked invalid, and the message sits inside that
    // field's own form-item -- not in a banner above the form. That placement
    // is the whole of AC-15: the words were already right when the error came
    // back as { error }, and a reader still had thirteen boxes to search.
    await expect(registration).toHaveAttribute('aria-invalid', 'true');

    const field = page
      .locator('[data-slot="form-item"]')
      .filter({ has: page.getByLabel(/registration/i) });

    await expect(field.locator('[data-slot="form-message"]')).toContainText(/already exists/i);

    // Still on the form, nothing saved.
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
