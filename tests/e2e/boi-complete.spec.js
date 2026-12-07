const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { requiredMailboxConfig, waitForEmail, extractLinkByText } = require('../../src/email/mailbox');
const { openCampaigns } = require('../../src/auth/openCampaigns');
const { previewAndClearPrefilledForm } = require('../../src/forms/visual-form-review');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { monitorVisualPageErrors } = require('../../src/utils/visual-error-monitor');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;
const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'boi-full-run.json');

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

test('TC-BOI-E2E-001: one BOI blast, one email, BOI form and payment gate', async ({ page }) => {
 
  const blastStatusTimeoutMs = Number(process.env.BLAST_STATUS_TIMEOUT_MS || 120000);
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const formReviewPauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 5000);
  const paymentGatePauseMs = Number(process.env.PAYMENT_GATE_VISUAL_PAUSE_MS || 30000);

  test.setTimeout(blastStatusTimeoutMs + emailPollTimeoutMs + formReviewPauseMs * 4 + paymentGatePauseMs + 180000);
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'QA_USERNAME and QA_PASSWORD are required');
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');
  test.skip(!process.env.BOI_TEST_ID_IMAGE_PATH, 'BOI_TEST_ID_IMAGE_PATH is required to upload an approved QA identification image');
  expect(fs.existsSync(path.resolve(process.env.BOI_TEST_ID_IMAGE_PATH)), 'BOI_TEST_ID_IMAGE_PATH must point to an existing image').toBeTruthy();

  await openCampaigns(page, {
    baseUrl,
    loginUrl,
    useSavedSession: process.env.REUSE_QA_SESSION === 'true',
  });

  await page.getByLabel('Status').selectOption('TEST');
  await page.getByLabel('Type').selectOption('BOI');
  await page.getByLabel('State').selectOption('FL');

  const postmarkTab = page.getByRole('button', { name: /^My Florida Postmark/i }).first();
  await expect(postmarkTab, 'My Florida Postmark tab must be visible').toBeVisible({ timeout: 20000 });
  await postmarkTab.click();

  const campaignRow = page
    .locator('tr.campaign-row[data-status="TEST"][data-type="BOI"][data-state="FL"]:not(.is-filtered-out)')
    .filter({ hasText: 'My Florida Corporate Filings' })
    .filter({ hasText: 'Boi postmark' })
    .first();
  await expect(campaignRow, 'TEST BOI campaign for My Florida Postmark must be visible')
    .toBeVisible({ timeout: 20000 });

  const createLink = campaignRow.locator('a[href*="blast_create.php"]').first();
  const campaignId = new URL(await createLink.getAttribute('href'), baseUrl).searchParams.get('id');
  expect(campaignId).toMatch(/^[a-f0-9]{24}$/i);
  await createLink.click();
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

  const newRow = page
  .locator('tbody tr')
  .filter({ hasText: campaignId })
  .filter({ hasText: 'NEW' })
  .filter({ hasText: 'LEADS-FL-blast_clean' })
  .first();
  await expect(newRow).toBeVisible({ timeout: 20000 });
  const blastId = (await newRow.locator('td').nth(14).innerText()).trim();
  expect(blastId).toMatch(/^[a-f0-9]{24}$/i);
  
  const sentAfter = new Date();
  saveRunContext({ campaignId, blastId, sentAfter: sentAfter.toISOString() });
  await newRow.getByRole('button', { name: 'Start', exact: true }).click();
  console.log(`[BOI E2E] campaignId=${campaignId} blastId=${blastId} started successfully`);
  await page.waitForTimeout(2000);

  const message = await waitForEmail({
    subject: ['File your mandatory BOI', 'BOI'],
    receivedAfter: sentAfter,
    folders: '[Gmail]/Spam,[Gmail]/Todos,INBOX',
  });
  const formLink = extractLinkByText(message.html, 'File your BOI');
  expect(formLink).toBeTruthy();
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#business_owners_number')).toBeVisible({ timeout: 20000 });
  await previewAndClearPrefilledForm(page);

  const imagePath = path.resolve(process.env.BOI_TEST_ID_IMAGE_PATH);
  expect(fs.existsSync(imagePath), 'BOI_TEST_ID_IMAGE_PATH must point to an existing image').toBeTruthy();
  expect(process.env.MAILBOX_RECIPIENT, 'MAILBOX_RECIPIENT is required as the company contact email').toBeTruthy();

  await page.locator('#business_owners_number').selectOption('1');
  await page.locator('#business_name').fill('test -- QA DEMO COMPANY LLC');
  const alternateName = page.locator('#alternate_name');
  if (await alternateName.isVisible()) await alternateName.fill('QA Demo');
  for (const selector of ['#business_email', '#company_email_visible']) {
    const field = page.locator(selector);
    if (await field.isVisible()) await field.fill(process.env.MAILBOX_RECIPIENT);
  }
  await page.locator('#contact_phone').fill('3055550100');
  await page.locator('#company_street').fill('123 Getaway Lane');
  await page.locator('#company_city').fill('Cityname');
  await page.locator('#company_state').selectOption('FL');
  await page.locator('#company_zip_code').fill('12345');
  await page.locator('#tax_identification_1').check();
  await page.locator('#tax_id').fill('00-0000000');
  await page.locator('#country_jurisdiction').fill('United States');
  await page.locator('#incorporation_state').selectOption('FL');
  await page.locator('#business_owner_first_name_0').fill('Name');
  await page.locator('#business_owner_last_name_0').fill('Surname');
  await page.locator('#date_birth_0').fill('1999-01-01');
  await page.locator('#business_country_usa_0').selectOption('USA');
  await page.locator('#business_address_0').fill('123 Getaway Lane');
  await page.locator('#business_city_0').fill('Cityname');
  await page.locator('#business_state_0').selectOption('FL');
  await page.locator('#business_zip_code_0').fill('12345');
  await page.locator('#identification_document_type_0').selectOption('STATE_ISSUED_DRIVERS_LICENSE');
  await page.locator('#identification_document_number_0').fill('S1234567890');
  await page.locator('#identification_country_0').selectOption('USA');
  const identificationState = page.locator('#identification_state_0');
  if (await identificationState.isVisible()) await identificationState.selectOption({ label: 'Florida' });
  await pauseForVisualReview(page);

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.locator('#upload_files_box').click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(imagePath);
  await page.locator('#modalCropImage').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: 'Use Photo', exact: true }).click();
  const uploadedImage = page.locator('#contedor .container-owners img[ng-src]').first();
  await uploadedImage.waitFor({ state: 'visible', timeout: 60000 });
  await expect.poll(() => uploadedImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);

  await expect(page.locator('#business_name')).toHaveValue('test -- QA DEMO COMPANY LLC');
  await expect(page.locator('#business_owners_number')).toHaveValue('1');
  await expect(uploadedImage).toBeVisible();
  console.log('BOI_QA_FORM_READY={"companyName":"test -- QA DEMO COMPANY LLC","ownerCount":1,"identificationImageUploaded":true}');
  await pauseForVisualReview(page);

  const terms = page.locator('.terms');
  await expect(terms).toBeVisible();
  await terms.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await expect.poll(() => terms.evaluate((element) =>
    element.scrollTop + element.clientHeight >= element.scrollHeight - 1)).toBe(true);
  await page.getByRole('button', { name: /Click to Accept Terms and Submit Form/i }).click();
  const signaturePage = new SignaturePage(page);
  await signaturePage.drawSignature();
  console.log('BOI_SIGNATURE_READY={"signatureDrawn":true,"awaitingSave":true}');
  await pauseForVisualReview(page);
  await signaturePage.saveSignature();
  console.log('BOI_SIGNATURE_SAVED');

  const continueButton = page.locator('button:visible').filter({ hasText: /Continue|Next|Payment/i }).last();
  if (await continueButton.count()) {
    await continueButton.click();
  }
  const cardNumber = page.locator('[name="card_number"], [name="cc-number"], input[placeholder="0000 000 0000 0000"]').first();
  const securityCode = page.locator('[name="security_code"], [name="cc-csc"], input[placeholder="CVV"]').first();
  await expect(cardNumber).toBeVisible({ timeout: 20000 });
  await expect(securityCode).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
  await expect(cardNumber).toHaveValue('');
  await expect(securityCode).toHaveValue('');
  if (paymentGatePauseMs > 0) {
    await page.waitForTimeout(paymentGatePauseMs);
  }
  console.log('BOI_E2E_PAYMENT_READY_FOR_MANUAL_VALIDATION');
});
