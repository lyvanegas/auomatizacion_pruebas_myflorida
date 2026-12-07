const { test, expect } = require('@playwright/test');
const readline = require('node:readline');
const { LoginPage } = require('../../src/auth');

function askForCredential(label) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(`${label}: `, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

test.describe('Login → Campaigns → Create Blast', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL not configured');
    const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
    const authPath = process.env.AUTH_PATH || '/login.php';
    const loginUrl = `${baseUrl.replace(/\/$/, '')}${authPath.startsWith('/') ? authPath : `/${authPath}`}`;

    const loginPage = new LoginPage(page);
    await loginPage.goto(loginUrl);
    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');
    test.skip(!username || !password, 'Credentials required');
    await loginPage.loginWith(username, password);
    await expect(page).not.toHaveURL(/login\.php$/i, { timeout: 20000 });
  });

  test('TC-BLAST-001: create a draft blast from campaigns page', async ({ page }) => {
    // Navigate to campaigns page
    const cleanBase = process.env.BASE_URL.replace(/\/+$/, '');
    await page.goto(`${cleanBase}/campaigns.php`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/campaigns\.php$/i, { timeout: 10000 });
    console.log('✅ Arrived at campaigns page');

    // Create Blast (draft)
    // Click the Create Blast button or link (flexible selector)
await page.waitForSelector('button:has-text("Create Blast"), a:has-text("Create Blast")', { timeout: 15000 });
await page.locator('button:has-text("Create Blast"), a:has-text("Create Blast")').first().click();
    await page.getByPlaceholder('Blast name').fill('BOI Demo Blast');
    await page.getByPlaceholder('Subject').fill('Build Business Credit');
    await page.getByPlaceholder('From email').fill('info@revbizus.com');
    await page.getByPlaceholder('Quantity').fill('1');
    await page.getByPlaceholder('Time To Send (sec)').fill('0');
    console.log('✅ Blast fields filled');
    await page.getByRole('button', { name: /Save Draft/i }).click();
    await expect(page.getByText('Draft saved')).toBeVisible({ timeout: 8000 });
    console.log('✅ Draft saved');

    // Navigate to blasts list
    await page.getByRole('button', { name: /Create Blast/i }).click();
    await page.waitForURL(/blasts\.php/i, { timeout: 15000 });
    console.log('✅ Navegado a blasts.php');

    // Start the last blast
    const startButtons = page.locator('button.btn-success:has-text("Start")');
    const lastStart = startButtons.last();
    await lastStart.click();
    console.log('✅ Botón Start del último blast pulsado');

    // Confirm start
    await page.getByRole('button', { name: /Accept/i }).click();
    console.log('✅ Confirmación de inicio aceptada');

    // Final evidence
    await page.screenshot({ path: 'evidence/create-blast-final.png', fullPage: true });
  });
});
