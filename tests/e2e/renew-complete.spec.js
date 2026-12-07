const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const {
  requiredMailboxConfig,
  waitForEmail,
  extractLearnMoreLink,
  extractAnnualReportLink,
  extractLinkByText,
} = require('../../src/email/mailbox');
const { FormPage } = require('../../src/forms/FormPage');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { previewPrefilledForm } = require('../../src/forms/visual-form-review');
const { monitorVisualPageErrors } = require('../../src/utils/visual-error-monitor');
const { openCampaigns } = require('../../src/auth/openCampaigns');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;
const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'renew-gateway-run.json');

test.beforeEach(async ({ page }, testInfo) => {
  monitorVisualPageErrors(page, testInfo);
});

function saveRunContext(context) {
  fs.mkdirSync(path.dirname(runContextPath), { recursive: true });
  fs.writeFileSync(runContextPath, JSON.stringify(context, null, 2));
}

function readRunContext() {
  if (!fs.existsSync(runContextPath)) {
    throw new Error(`Saved RENEW run context was not found at ${runContextPath}`);
  }

  const context = JSON.parse(fs.readFileSync(runContextPath, 'utf8'));
  if (
    !/^[a-f0-9]{24}$/i.test(context.campaignId || '')
    || !/^[a-f0-9]{24}$/i.test(context.blastId || '')
    || !Number.isFinite(Date.parse(context.sentAfter))
  ) {
    throw new Error(`Saved RENEW run context is invalid at ${runContextPath}`);
  }

  return context;
}

async function pauseForVisualReview(page, variableName) {
  const pauseMs = Number(process.env[variableName] || 0);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

/**
 * TC-RENEW-E2E-001: Execute the full RENEW flow up to the payment gateway.
 * The test stops after verifying that the payment fields are visible – no card data is entered.
 */
test('TC-RENEW-E2E-001: complete RENEW flow up to payment gateway (no payment submission)', async ({ page }) => {
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const emailPollIntervalMs = Number(process.env.EMAIL_POLL_INTERVAL_MS || 10000);
  const blastQuantity = Number(process.env.RENEW_BLAST_QUANTITY || 10);
  const expectedSubjects = (process.env.RENEW_EXPECTED_SUBJECT || 'Annual Report|Renew|Postmark')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  const resumeExistingBlast = process.env.RENEW_RESUME_EXISTING_BLAST === 'true';

  test.setTimeout(600000);
  expect(Number.isInteger(blastQuantity) && blastQuantity > 0, 'RENEW_BLAST_QUANTITY must be a positive integer').toBeTruthy();
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(
    !resumeExistingBlast && (!process.env.QA_USERNAME || !process.env.QA_PASSWORD),
    'Credentials are required to create a new blast',
  );
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');

  let sentAfter;
  if (resumeExistingBlast) {
    const context = readRunContext();
    sentAfter = new Date(context.sentAfter);
    console.log(`[RENEW E2E] Resuming blastId=${context.blastId} for campaignId=${context.campaignId}`);
  } else {
    // 1️⃣ Open Campaigns using standalone login or the shared authenticated state
    await openCampaigns(page, {
      baseUrl,
      loginUrl,
      useSavedSession: process.env.REUSE_QA_SESSION === 'true',
    });

    // 2️⃣ Filter the RENEW campaign (My Florida Postmark) – Status TEST, Type RENEW, State FL
    await page.getByLabel('Status').selectOption('TEST');
    await page.waitForTimeout(500);
    await page.getByLabel('Type').selectOption('RENEW');
    await page.waitForTimeout(500);
    await page.getByLabel('State').selectOption('FL');
    await page.waitForTimeout(500);

    const postmarkTab = page.getByRole('button', { name: /^My Florida Postmark/i }).first();
    await expect(postmarkTab, 'My Florida Postmark tab must be visible').toBeVisible({ timeout: 20000 });
    await postmarkTab.click();

    const campaignRow = page
      .locator('tr.campaign-row[data-status="TEST"][data-type="RENEW"][data-state="FL"]:not(.is-filtered-out)')
      .filter({ has: page.locator('a[href*="owner=My+Florida+Postmark"], a[href*="69b9788e5bb555c7501f44ac"]') })
      .first();

    await expect(campaignRow, 'My Florida Postmark (RENEW) campaign row must be visible')
      .toBeVisible({ timeout: 20000 });

    if (process.env.RENEW_INSPECT_ONLY === 'true') {
      await pauseForVisualReview(page, 'RENEW_INSPECT_PAUSE_MS');
      console.log('RENEW_CAMPAIGN_READY_FOR_VISUAL_VALIDATION');
      return;
    }

    // 3️⃣ Open the Blast creation page
    const createBlastLink = campaignRow.locator('a[href*=\"blast_create.php\"]').first();
    const campaignId = new URL(await createBlastLink.getAttribute('href'), baseUrl).searchParams.get('id');
    expect(campaignId).toMatch(/^[a-f0-9]{24}$/i);
    await createBlastLink.click();
    await expect(page).toHaveURL(/blast_create\.php/i, { timeout: 20000 });

    // 4️⃣ Create a NEW blast from the authorized QA source
    await page.locator('select[name=\"data_from\"]').selectOption('DB');
    await page.locator('select[name=\"data_type\"]').selectOption('NEW');
    await page.locator('select[name=\"db_table\"]').selectOption('blast_clean_v2');
    await page.locator('select[name=\"sort\"]').selectOption('ASC');
    await page.locator('input[name=\"quantity\"]').fill(String(blastQuantity));
    await page.locator('input[name=\"time_to_send\"]').fill('0');
    await page.getByRole('button', { name: /CREATE BLAST|Create Blast/i }).click();

    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });
    const newBlastRow = page
      .locator('tbody tr')
      .filter({ hasText: campaignId })
      .filter({ hasText: 'NEW' })
      .first();
    await expect(newBlastRow).toBeVisible({ timeout: 20000 });
    const blastId = (await newBlastRow.locator('td').nth(14).innerText()).trim();
    expect(blastId).toMatch(/^[a-f0-9]{24}$/i);

    // 5️⃣ Start the blast (non‑blocking)
    sentAfter = new Date();
    saveRunContext({ campaignId, blastId, sentAfter: sentAfter.toISOString() });
    await newBlastRow.getByRole('button', { name: 'Start', exact: true }).click();
    console.log(`[RENEW E2E] Started blastId=${blastId} for campaignId=${campaignId}`);
    await page.waitForTimeout(2000);
  }

  // 6️⃣ Poll for the RENEW email
  const message = await waitForEmail({
    subject: expectedSubjects,
    from: process.env.RENEW_EXPECTED_FROM || process.env.EMAIL_EXPECTED_FROM,
    receivedAfter: sentAfter,
    timeoutMs: emailPollTimeoutMs,
    intervalMs: emailPollIntervalMs,
    folders: '[Gmail]/Spam,[Gmail]/Todos,INBOX',
  });

  expect(message.to).toContain(process.env.MAILBOX_RECIPIENT);
  const formLink = extractLearnMoreLink(message.html)
    || extractAnnualReportLink(message.html)
    || extractLinkByText(message.html, 'Renew Now')
    || extractLinkByText(message.html, 'File Now');
  expect(formLink, 'The RENEW email must contain a valid CTA link').toBeTruthy();

  // 7️⃣ Complete the authorized QA form and signature to reveal the payment gate
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('input[placeholder="Enter FEI/EIN Number"]')).toBeVisible({ timeout: 20000 });
  await previewPrefilledForm(page);
  const formPage = new FormPage(page);
  await formPage.fillBasicInformation({
    feiEin: process.env.FORM_TEST_FEI_EIN,
    companyPhone: process.env.FORM_TEST_PHONE || '3055550100',
    acceptTerms: false,
  });
  await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');

  await page.getByRole('button', { name: /Click to Accept Terms and Submit Form/i }).click();
  const signaturePage = new SignaturePage(page);
  await signaturePage.drawSignature();
  await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
  await signaturePage.saveSignature();

  await expect(page.locator('[name=\"card_number\"], [name=\"cc-number\"]')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
  await pauseForVisualReview(page, 'PAYMENT_GATE_VISUAL_PAUSE_MS');

  console.log('RENEW_PAYMENT_GATEWAY_READY_FOR_MANUAL_VALIDATION');
});
