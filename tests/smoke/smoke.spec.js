const { test, expect } = require('@playwright/test');

test('smoke: Playwright starts and opens a page', async ({ page }) => {
  const url = process.env.BASE_URL || 'https://example.com';

  await page.goto(url, { waitUntil: 'domcontentloaded' });

  await expect(page).toHaveTitle(/.+/);
  await expect(page.locator('body')).toBeVisible();
});
