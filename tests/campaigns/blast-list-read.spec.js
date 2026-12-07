const { test, expect } = require('@playwright/test');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;

test('TC-BLAST-READ-001: opens the current blast list without changing it', async ({ page }) => {
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'QA_USERNAME and QA_PASSWORD are required');

  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
  await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Blasts', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 20000 });

  const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
  if (visualPauseMs > 0) {
    await page.waitForTimeout(visualPauseMs);
  }
});
