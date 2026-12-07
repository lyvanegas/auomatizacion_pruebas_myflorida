const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;
const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'mca-full-run.json');

test('TC-MCA-BLAST-STATUS-001: reads the status of the saved MCA blast', async ({ page }) => {
  test.skip(!fs.existsSync(runContextPath), 'No saved MCA blast context is available');
  test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'QA_USERNAME and QA_PASSWORD are required');

  const { blastId } = JSON.parse(fs.readFileSync(runContextPath, 'utf8'));
  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
  await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Blasts', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

  let blastRow = page.locator('tbody tr').filter({ hasText: blastId }).first();
  if (!(await blastRow.count())) {
    await page.locator('select[name="status"]').selectOption('FINISHED');
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.waitForTimeout(1000);
    blastRow = page.locator('tbody tr').filter({ hasText: blastId }).first();
  }

  await expect(blastRow).toBeVisible({ timeout: 20000 });
  const status = (await blastRow.locator('td').nth(1).innerText()).trim();
  console.log(`MCA_BLAST_STATUS=${status}`);
  expect(['NEW', 'RUNNING', 'FINISHED']).toContain(status);
});
