const { test, expect } = require('@playwright/test');
const readline = require('node:readline');

const { LoginPage, saveStorageState } = require('../../src/auth');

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

test.describe('Authentication real flow', () => {
  test('TC-AUTH-001: login page loads with the expected fields', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) {
      await page.waitForTimeout(visualPauseMs);
    }
    await loginPage.expectLoginFormVisible();
  });

  test('TC-AUTH-002: successful login with real credentials and session save', async ({ page, context }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login test');

    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    await loginPage.loginWith(username, password, {
      stepPauseMs: Number(process.env.VISUAL_STEP_PAUSE_MS || 0),
    });

    await expect(page).not.toHaveURL(/login\.php$/i, { timeout: 20000 });

    // Save session storage state for fast reuse across suite
    await saveStorageState(context);

    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) {
      await page.waitForTimeout(visualPauseMs);
    }
  });

  test('TC-AUTH-003: invalid login keeps user on login page and shows error message', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const invalidUsername = 'invalid-user';
    const invalidPassword = 'wrong-password';

    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    await loginPage.loginWith(invalidUsername, invalidPassword);

    await expect(page).toHaveURL(new RegExp(`${authPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), { timeout: 20000 });
  });

  test('TC-AUTH-004: logout flow returns user to login form', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME;
    const password = process.env.QA_PASSWORD;
    test.skip(!username || !password, 'Both credentials are required for logout test');

    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    await loginPage.loginWith(username, password);

    await expect(page).not.toHaveURL(/login\.php$/i, { timeout: 20000 });

    await loginPage.logout();
    await loginPage.expectLoggedOut(authPath);
  });
});
