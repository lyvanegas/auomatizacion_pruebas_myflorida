const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, waitForEmail, extractLinkByText } = require('../../src/email/mailbox');
const { previewAndClearPrefilledForm } = require('../../src/forms/visual-form-review');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { monitorVisualPageErrors } = require('../../src/utils/visual-error-monitor');

const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'boi-full-run.json');
const mailboxFolders = '[Gmail]/Spam,[Gmail]/Todos,INBOX';

test.beforeEach(async ({ page }, testInfo) => {
  monitorVisualPageErrors(page, testInfo);
});

async function pauseForVisualReview(page, variableName) {
  const pauseMs = Number(process.env[variableName] || 0);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

test('TC-BOI-FORM-RESUME-001: completes the saved BOI email form and stops at payment', async ({ page }) => {
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  test.setTimeout(emailPollTimeoutMs + 420000);
  test.skip(!fs.existsSync(runContextPath), 'No saved BOI blast context is available');
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');
  test.skip(!process.env.BOI_TEST_ID_IMAGE_PATH, 'BOI_TEST_ID_IMAGE_PATH is required to upload an approved QA identification image');

  const { sentAfter } = JSON.parse(fs.readFileSync(runContextPath, 'utf8'));
  const message = await waitForEmail({
    subject: ['File your mandatory BOI', 'File your BOI'],
    from: process.env.BOI_EXPECTED_FROM || 'boi@flcorpfiling.com',
    receivedAfter: new Date(sentAfter),
    folders: mailboxFolders,
    timeoutMs: emailPollTimeoutMs,
  });
  const formLink = extractLinkByText(message.html, 'File your BOI');
  expect(formLink, 'The BOI email must contain a File your BOI link').toBeTruthy();

  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#business_owners_number')).toBeVisible({ timeout: 20000 });
  await previewAndClearPrefilledForm(page);
  const imagePath = path.resolve(process.env.BOI_TEST_ID_IMAGE_PATH);
  expect(fs.existsSync(imagePath), 'BOI_TEST_ID_IMAGE_PATH must point to an existing image').toBeTruthy();
  expect(process.env.MAILBOX_RECIPIENT, 'MAILBOX_RECIPIENT is required as the company contact email').toBeTruthy();

  await page.locator('#business_owners_number').selectOption('1');
  await page.locator('#business_name').fill('test -- QA DEMO COMPANY LLC');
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
  await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.locator('#upload_files_box').click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(imagePath);
  await page.locator('#modalCropImage').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: 'Use Photo', exact: true }).click();
  const uploadedImage = page.locator('#contedor .container-owners img[ng-src]').first();
  await uploadedImage.waitFor({ state: 'visible', timeout: 60000 });
  await expect.poll(() => uploadedImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');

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
  await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
  await signaturePage.saveSignature();

  const paymentHeading = page.getByRole('heading', { name: 'Payment' });
  if (!(await paymentHeading.count())) {
    const continueButton = page.locator('button:visible').filter({ hasText: /Continue|Next|Payment/i }).last();
    if (await continueButton.count()) await continueButton.click();
  }

  const cardNumber = page.locator('[name="card_number"], [name="cc-number"], input[placeholder="0000 000 0000 0000"]').first();
  const securityCode = page.locator('[name="security_code"], [name="cc-csc"], input[placeholder="CVV"]').first();
  await expect(cardNumber).toBeVisible({ timeout: 20000 });
  await expect(securityCode).toBeVisible({ timeout: 20000 });
  await expect(cardNumber).toHaveValue('');
  await expect(securityCode).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
  await pauseForVisualReview(page, 'PAYMENT_GATE_VISUAL_PAUSE_MS');
  console.log('BOI_PAYMENT_READY_FOR_MANUAL_VALIDATION');
});
