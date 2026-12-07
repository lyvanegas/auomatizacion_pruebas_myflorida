const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, waitForEmail, extractLearnMoreLink } = require('../../src/email/mailbox');
const { sanitizeErrorMessage } = require('../../src/evidence/manifest-reporter');
const { fillFieldIfEmpty, previewPrefilledForm } = require('../../src/forms/visual-form-review');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { monitorVisualPageErrors } = require('../../src/utils/visual-error-monitor');

const runContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'mca-full-run.json');
const mailboxFolders = '[Gmail]/Spam,[Gmail]/Todos,INBOX';
const syntheticFormData = {
  companyName: 'QA MCA Demo LLC',
  fullName: 'QA Test Contact',
  phone: '2025550100',
  email: 'mca-qa@example.invalid',
  address: '123 QA Test Lane',
  city: 'Miami',
  state: 'FL',
  zip: '33101',
  ownerName: 'QA Test Owner',
};

test.beforeEach(async ({ page }, testInfo) => {
  monitorVisualPageErrors(page, testInfo);
});

function getSyntheticFormData() {
  const feiEin = (process.env.FORM_TEST_FEI_EIN || '').replace(/\D/g, '');
  if (!/^\d{9}$/.test(feiEin)) {
    throw new Error('FORM_TEST_FEI_EIN must contain exactly 9 digits of synthetic QA data.');
  }
  return { ...syntheticFormData, feiEin };
}

async function pauseForVisualReview(page, variableName) {
  const pauseMs = Number(process.env[variableName] || 0);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

test('TC-MCA-FORM-RESUME-001: completes the saved MCA email form and stops at payment', async ({ page }) => {
  const emailPollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const expectedSubjects = (process.env.EMAIL_EXPECTED_SUBJECT || '')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);

  test.setTimeout(emailPollTimeoutMs + 420000);
  test.skip(!fs.existsSync(runContextPath), 'No saved MCA blast context is available');
  test.skip(!requiredMailboxConfig(), 'Mailbox configuration is required');
  test.skip(!expectedSubjects.length, 'EMAIL_EXPECTED_SUBJECT is required');

  const syntheticData = getSyntheticFormData();
  try {
    const { sentAfter } = JSON.parse(fs.readFileSync(runContextPath, 'utf8'));
    const message = await waitForEmail({
      subject: expectedSubjects,
      from: process.env.EMAIL_EXPECTED_FROM,
      receivedAfter: new Date(sentAfter),
      folders: mailboxFolders,
      timeoutMs: emailPollTimeoutMs,
    });
    const formLink = extractLearnMoreLink(message.html);
    expect(formLink, 'The MCA email must contain a Learn More link').toBeTruthy();

    await page.goto(formLink, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Basic Information' })).toBeVisible({ timeout: 20000 });
    await previewPrefilledForm(page);

    await page.getByRole('textbox', { name: 'Company Legal Name' }).fill(syntheticData.companyName);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Tax ID / FEI-EIN' }), syntheticData.feiEin);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Full Name' }), syntheticData.fullName);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Phone *' }), syntheticData.phone);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Email' }), syntheticData.email);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Address' }), syntheticData.address);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'City' }), syntheticData.city);
    await fillFieldIfEmpty(page.getByRole('combobox', { name: 'State' }), syntheticData.state);
    await fillFieldIfEmpty(page.getByRole('textbox', { name: 'Zip Code' }), syntheticData.zip);
    const termsCheckbox = page.locator('input[type="checkbox"]');
    if (!(await termsCheckbox.isChecked())) {
      await page.getByText(/I agree to the Terms & Conditions/i).click();
    }
    await expect(termsCheckbox).toBeChecked();
    await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
    await page.getByRole('button', { name: 'Next Step', exact: true }).click();

    const signaturePage = new SignaturePage(page);
    await signaturePage.drawSignature();
    await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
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
      await fillFieldIfEmpty(ownerName, syntheticData.ownerName);
      await fillFieldIfEmpty(page.locator('[name="owner_phone"]'), syntheticData.phone);
      await fillFieldIfEmpty(page.locator('[name="owner_percentage"]'), '100');
      await pauseForVisualReview(page, 'FORM_VISUAL_PAUSE_MS');
      await page.getByRole('button', { name: 'Continue to Payment', exact: true }).click();
    } else {
      console.log('MCA form moved directly from signature to payment.');
    }

    await expect(page.getByRole('heading', { name: 'Payment' })).toBeVisible({ timeout: 20000 });
    const securityCode = page.locator('[name="cc-csc"]');
    await expect(cardNumber).toBeVisible({ timeout: 20000 });
    await expect(securityCode).toBeVisible({ timeout: 20000 });
    await expect(cardNumber).toHaveValue('');
    await expect(securityCode).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
    await pauseForVisualReview(page, 'PAYMENT_GATE_VISUAL_PAUSE_MS');
    console.log('MCA_PAYMENT_READY_FOR_MANUAL_VALIDATION');
  } catch (error) {
    process.stderr.write(`[${new Date().toISOString()}] [${test.info().title}] Test error: ${sanitizeErrorMessage(error.message)}\n`);
    throw new Error(sanitizeErrorMessage(error.message));
  }
});
