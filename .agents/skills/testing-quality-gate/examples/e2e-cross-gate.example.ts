// Example: Playwright E2E Cross-Module Gate Verification Outline
import { test, expect } from '@playwright/test';

test('blocks NORMAL CR approval when asset is FROZEN_FOR_REFACTOR', async ({ page }) => {
  await page.goto('/change-requests');
  await expect(page.getByTestId('gate-asset-frozen')).toHaveAttribute('data-status', 'blocked');
});
