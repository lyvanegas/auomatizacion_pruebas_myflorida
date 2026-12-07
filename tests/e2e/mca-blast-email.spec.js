const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, waitForEmail } = require('../../src/email/mailbox');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;

async function pauseForVisualReview(page) {
  const pauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

test('TC-MCA-BLAST-EMAIL-001: sends one MCA test blast and validates its received email', async ({ page }) => {
  const blastStatusTimeoutMs = Number(process.env.BLAST_STATUS_TIMEOUT_MS || 120000);
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const emailPollIntervalMs = Number(process.env.EMAIL_POLL_INTERVAL_MS || 10000);
  const expectedSubjects = (process.env.EMAIL_EXPECTED_SUBJECT || '')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);

  test.setTimeout(blastStatusTimeoutMs + emailPollTimeoutMs + 120000);
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'QA_USERNAME and QA_PASSWORD are required');
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');
  test.skip(!expectedSubjects.length, 'EMAIL_EXPECTED_SUBJECT is required to validate this blast safely');

  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
  await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
  await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

  await page.getByLabel('Status').selectOption('TEST');
  await page.getByLabel('Type').selectOption('MCA');
  await page.getByLabel('State').selectOption('FL');

  const campaignRow = page
    .locator('tr.campaign-row[data-status="TEST"][data-type="MCA"][data-state="FL"]:not(.is-filtered-out)')
    .filter({ hasText: 'Business Revenue' })
    .first();
  await expect(campaignRow).toBeVisible({ timeout: 20000 });

  const createBlastLink = campaignRow.locator('a[href*="blast_create.php"]').first();
  const campaignId = new URL(await createBlastLink.getAttribute('href'), baseUrl).searchParams.get('id');
  expect(campaignId).toMatch(/^[a-f0-9]{24}$/i);
  await createBlastLink.click();
  await expect(page).toHaveURL(/blast_create\.php/i, { timeout: 20000 });

  await page.locator('select[name="data_from"]').selectOption('DB');
  await page.locator('select[name="data_type"]').selectOption('NEW');
  await page.locator('select[name="db_table"]').selectOption('blast_clean');
  await page.locator('select[name="sort"]').selectOption('ASC');
  await page.locator('input[name="quantity"]').fill('1');
  await page.locator('input[name="time_to_send"]').fill('0');
  await pauseForVisualReview(page);

  await page.getByRole('button', { name: /CREATE BLAST|Create Blast/i }).click();
  await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

  const newBlastRow = page
    .locator('tbody tr')
    .filter({ hasText: campaignId })
    .filter({ hasText: 'NEW' })
    .filter({ hasText: 'LEADS-FL-blast_clean' })
    .first();
  await expect(newBlastRow).toBeVisible({ timeout: 20000 });
  const blastId = (await newBlastRow.locator('td').nth(14).innerText()).trim();
  expect(blastId).toMatch(/^[a-f0-9]{24}$/i);
  await pauseForVisualReview(page);

  const sentAfter = new Date();
  await newBlastRow.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(2000);

  const message = await waitForEmail({
    subject: expectedSubjects,
    from: process.env.EMAIL_EXPECTED_FROM,
    receivedAfter: sentAfter,
    timeoutMs: emailPollTimeoutMs,
    intervalMs: emailPollIntervalMs,
  });

  expect(message.to).toContain(process.env.MAILBOX_RECIPIENT);
  expect(expectedSubjects.some((subject) => message.subject.includes(subject))).toBeTruthy();
  expect(`${message.text}\n${message.html}`).toContain('Learn More');
});
