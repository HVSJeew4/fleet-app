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

const PAGES = ['/app/dashboard', '/app/vehicles'] as const;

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

        for (const path of PAGES) {
          await page.goto(path);
          await expect(page.locator('main')).toBeVisible();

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
