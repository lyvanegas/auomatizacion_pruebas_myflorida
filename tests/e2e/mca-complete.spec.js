const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, waitForEmail, extractLearnMoreLink } = require('../../src/email/mailbox');
const { fillFieldIfEmpty, previewPrefilledForm } = require('../../src/forms/visual-form-review');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { monitorVisualPageErrors } = require('../../src/utils/visual-error-monitor');
const { openCampaigns } = require('../../src/auth/openCampaigns');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;
const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'mca-full-run.json');

test.beforeEach(async ({ page }, testInfo) => {
  monitorVisualPageErrors(page, testInfo);
});

function saveRunContext(context) {
  fs.mkdirSync(path.dirname(runContextPath), { recursive: true });
  fs.writeFileSync(runContextPath, JSON.stringify(context, null, 2));
}

async function pauseForVisualReview(page) {
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 0);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

test('TC-MCA-E2E-001: one MCA blast, email, form, signature and payment gate', async ({ page }) => {
  const blastStatusTimeoutMs = Number(process.env.BLAST_STATUS_TIMEOUT_MS || 120000);
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const emailPollIntervalMs = Number(process.env.EMAIL_POLL_INTERVAL_MS || 10000);
  const paymentGatePauseMs = Number(process.env.PAYMENT_GATE_VISUAL_PAUSE_MS || 30000);
  const expectedSubjects = (process.env.EMAIL_EXPECTED_SUBJECT || '')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);

  test.setTimeout(blastStatusTimeoutMs + emailPollTimeoutMs + paymentGatePauseMs + 120000);
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(
    process.env.REUSE_QA_SESSION !== 'true' && (!process.env.QA_USERNAME || !process.env.QA_PASSWORD),
    'QA_USERNAME and QA_PASSWORD are required unless a saved QA session is used',
  );
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');
  test.skip(!expectedSubjects.length, 'EMAIL_EXPECTED_SUBJECT is required to validate this blast safely');

  await openCampaigns(page, {
    baseUrl,
    loginUrl,
    useSavedSession: process.env.REUSE_QA_SESSION === 'true',
  });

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

  const sentAfter = new Date();
  saveRunContext({ campaignId, blastId, sentAfter: sentAfter.toISOString() });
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

  const formLink = extractLearnMoreLink(message.html);
  expect(formLink, 'The MCA email must contain a Learn More link').toBeTruthy();
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Basic Information' })).toBeVisible({ timeout: 20000 });
  await previewPrefilledForm(page);

  await page.locator('[name="company_name"]').fill(process.env.FORM_TEST_COMPANY_NAME || 'test Business Revenue QA');
  await fillFieldIfEmpty(page.locator('[name="company_phone"]'), process.env.FORM_TEST_PHONE || '3055550100');
  const termsCheckbox = page.locator('input[type="checkbox"]');
  if (!(await termsCheckbox.isChecked())) {
    await page.getByText(/I agree to the Terms & Conditions/i).click();
  }
  await pauseForVisualReview(page);
  await page.getByRole('button', { name: 'Next Step', exact: true }).click();

  const signaturePage = new SignaturePage(page);
  await signaturePage.drawSignature();
  await pauseForVisualReview(page);
  await signaturePage.saveSignature();

  const ownerName = page.locator('[name="owner_name"]');
  const cardNumber = page.locator('[name="cc-number"]');
  await expect.poll(
    async () => (await ownerName.isVisible()) || (await cardNumber.isVisible()),
    {
      timeout: 20000,
      message: 'After signature, either owner information or payment fields should be visible.',
    },
  ).toBeTruthy();

  if (await ownerName.isVisible()) {
    await fillFieldIfEmpty(ownerName, process.env.FORM_TEST_OWNER_NAME || 'QA Test Owner');
    await fillFieldIfEmpty(page.locator('[name="owner_phone"]'), process.env.FORM_TEST_PHONE || '3055550100');
    await fillFieldIfEmpty(page.locator('[name="owner_percentage"]'), '100');
    await pauseForVisualReview(page);
    await page.getByRole('button', { name: 'Continue to Payment', exact: true }).click();
  } else {
    console.log('MCA form moved directly from signature to payment.');
  }

  await expect(page.getByRole('heading', { name: 'Payment' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-number"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-csc"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-number"]')).toHaveValue('');
  await expect(page.locator('[name="cc-csc"]')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
  if (paymentGatePauseMs > 0) {
    await page.waitForTimeout(paymentGatePauseMs);
  }
  console.log('MCA_PAYMENT_READY_FOR_MANUAL_VALIDATION');
});
