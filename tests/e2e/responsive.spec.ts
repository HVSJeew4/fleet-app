import { test, expect, type Page } from '@playwright/test';

/**
 * Spec AC-18: the console renders at 1280, 768 and 375 px in both themes
 * without horizontal overflow.
 *
 * Nothing asserted this before. It is the kind of criterion that is easy to
 * satisfy by eye on the machine it was built on and easy to lose on the next
 * change, because a single wide table or an unwrapped toolbar breaks it and
 * neither lint nor typecheck can see it.
 *
 * Overflow is measured as documentElement.scrollWidth exceeding its
 * clientWidth. The vehicle table is deliberately horizontally scrollable --
 * `overflow-x-auto` on its own wrapper, which is how a dense table survives a
 * phone -- so the check is that the PAGE does not scroll sideways, not that no
 * element inside it does.
 */

const PASSWORD = process.env.DEMO_PASSWORD;

test.skip(
  PASSWORD === undefined || PASSWORD === '',
  'Set DEMO_PASSWORD to run the console against a seeded project.'
);

const SIZES = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const THEMES = ['light', 'dark'] as const;

/**
 * Each page names the thing that proves it has finished rendering. They differ --
 * the dashboard is still the placeholder change 001 left, the vehicle list is
 * a bare table, and only the detail page builds itself out of Section cards --
 * so a single selector cannot stand for all three.
 *
 * The detail page is here because it is the widest thing the console renders:
 * eight sections, a six-column figure grid and a table. If a 375px overflow
 * exists anywhere, it is there.
 */
const PAGES = [
  { path: '/app/dashboard', ready: 'main h1' },
  { path: '/app/vehicles', ready: 'tbody tr' },
  { path: '/app/vehicles/20000000-0000-4000-8000-000000000009', ready: '[data-slot="card"]' },
] as const;

async function signIn(page: Page): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill('manager@demo.invalid');
  await page.locator('#password').fill(PASSWORD as string);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/app\//);
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.documentElement;
    return el.scrollWidth - el.clientWidth;
  });
}

for (const theme of THEMES) {
  test.describe(`${theme} theme (AC-18)`, () => {
    test.use({ colorScheme: theme });

    for (const size of SIZES) {
      test(`the console fits at ${size.width}px (${size.name})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await signIn(page);

        for (const { path, ready } of PAGES) {
          await page.goto(path);

          // The sections are async server components. A width measured before
          // they stream in is a measurement of an empty page, and an empty
          // page never overflows -- so this test would pass without ever
          // looking at the layout it exists to check.
          await expect(page.locator(ready).first()).toBeVisible();
          await page.waitForLoadState('networkidle');

          // A pixel or two of rounding is not a layout bug; a stray wide
          // element is tens or hundreds.
          expect(
            await horizontalOverflow(page),
            `${path} overflows horizontally at ${size.width}px in ${theme}`
          ).toBeLessThanOrEqual(2);
        }
      });
    }
  });
}
