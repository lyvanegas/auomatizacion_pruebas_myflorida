const { test, expect } = require('@playwright/test');
const readline = require('node:readline');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const authPath = process.env.AUTH_PATH || '/login.php';
const loginUrl = `${baseUrl.replace(/\/$/, '')}${authPath.startsWith('/') ? authPath : `/${authPath}`}`;

function askForCredential(label) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(`${label}: `, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

test.describe('Authentication flow', () => {
  test('TC-AUTH-001: login page loads with the expected form fields', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveTitle(/Login/i);
    await expect(page.getByPlaceholder('username')).toBeVisible({ timeout: 15000 });
    await expect(page.getByPlaceholder('********')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Login' })).toBeVisible({ timeout: 15000 });
  });

  test('TC-AUTH-002: successful login flow using explicit locators', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login test');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });

    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).not.toHaveURL(/login\.php$/i, { timeout: 20000 });
  });
});
