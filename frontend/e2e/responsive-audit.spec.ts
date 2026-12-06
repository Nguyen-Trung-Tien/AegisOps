import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
] as const;

const ROUTES = [
  '/en/login',
  '/en',
  '/en/assets',
  '/en/tech-debt',
  '/en/change-requests',
  '/en/jit-access',
  '/en/firewall',
  '/en/audit-logs',
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`Anti-Scroll & Responsive Audit (${vp.name})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const route of ROUTES) {
      test(`${route} has zero horizontal overflow at ${vp.width}px`, async ({
        page,
      }) => {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        const overflow = await page.evaluate(() => {
          return (
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth
          );
        });
        expect(overflow).toBe(false);
      });
    }
  });
}
