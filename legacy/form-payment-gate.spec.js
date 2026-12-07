const { test, expect } = require('@playwright/test');

const {
  requiredMailboxConfig,
  waitForEmail,
  extractLearnMoreLink,
} = require('../../src/email/mailbox');

test('TC-FORM-002: visual form flow stops safely at payment gateway', async ({ page }) => {
  const pollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 1200);
  test.setTimeout(pollTimeoutMs + 120000);
  test.skip(!requiredMailboxConfig(), 'Configure mailbox IMAP variables before opening the form');

  const subjects = (process.env.EMAIL_EXPECTED_SUBJECT || 'Is Your Personal Credit Funding Your Business?|Build Business Credit')
    .split('|').map((subject) => subject.trim()).filter(Boolean);
  const message = await waitForEmail({ subject: subjects });
  const formLink = extractLearnMoreLink(message.html);
  expect(formLink).toBeTruthy();

  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(pauseMs);
  await expect(page.getByRole('heading', { name: 'Basic Information' })).toBeVisible();

  const companyName = process.env.FORM_TEST_COMPANY_NAME || 'test Business Revenue QA';
  await page.locator('[name="company_name"]').fill(companyName);
  await page.waitForTimeout(pauseMs);
  await page.locator('[name="company_phone"]').fill(process.env.FORM_TEST_PHONE || '3055550100');
  await page.waitForTimeout(pauseMs);
  await page.getByText(/I agree to the Terms & Conditions/i).click();
  await page.waitForTimeout(pauseMs);
  await page.getByRole('button', { name: 'Next Step', exact: true }).click();
  await page.waitForTimeout(1800);

  const signatureCanvas = page.locator('canvas:visible').last();
  if (await signatureCanvas.count()) {
    const box = await signatureCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 35, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 35, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(pauseMs);
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.waitForTimeout(pauseMs);
    }
  }

  await expect(page.getByRole('heading', { name: 'Owner Information' })).toBeVisible({ timeout: 20000 });
  await page.locator('[name="owner_name"]').fill(process.env.FORM_TEST_OWNER_NAME || 'QA Test Owner');
  await page.waitForTimeout(pauseMs);
  await page.locator('[name="owner_phone"]').fill(process.env.FORM_TEST_PHONE || '3055550100');
  await page.waitForTimeout(pauseMs);
  await page.locator('[name="owner_percentage"]').fill('100');
  await page.waitForTimeout(pauseMs);
  await page.getByRole('button', { name: 'Continue to Payment', exact: true }).click();
  await page.waitForTimeout(2500);

  await expect(page.getByRole('heading', { name: 'Payment' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-number"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-csc"]')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });

  console.log('PAYMENT_READY_FOR_MANUAL_VALIDATION');
});
