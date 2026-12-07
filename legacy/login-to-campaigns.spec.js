const { test, expect } = require('@playwright/test');
const readline = require('node:readline');

const { LoginPage, saveStorageState } = require('../../src/auth');

// Build login URL (same logic as existing login test)
const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const authPath = process.env.AUTH_PATH || '/login.php';
const loginUrl = `${baseUrl.replace(/\/$/, '')}${authPath.startsWith('/') ? authPath : `/${authPath}`}`;

function askForCredential(label) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(`${label}: `, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

test.describe('Login → Campaigns flow', () => {
  // Re‑use login steps for each test
  test.beforeEach(async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL not configured');
    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');
    test.skip(!username || !password, 'Credentials required');
    await loginPage.loginWith(username, password);
    await expect(page).not.toHaveURL(/login\\.php$/i, { timeout: 20000 });
  });

  test('TC-LOGIN-001: after successful login navigate to campaigns page', async ({ page }) => {
    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) await page.waitForTimeout(visualPauseMs);

    // Build base URL without trailing slash for navigation
    const cleanBase = process.env.BASE_URL.replace(/\/+$/, '');
    await page.goto(`${cleanBase}/campaigns.php`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/campaigns\.php$/i, { timeout: 10000 });
    console.log('✅ Arrived at campaigns page');
  });
});
