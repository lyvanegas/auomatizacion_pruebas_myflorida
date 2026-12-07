const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, moveMatchingSpamToInbox, waitForEmail, extractLinkByText } = require('../../src/email/mailbox');

test('TC-BOI-EMAIL-002: completes one BOI owner and stops at payment', async ({ page }) => {
  const pollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 1200);
  test.setTimeout(pollTimeoutMs + 150000);
  test.skip(!requiredMailboxConfig(), 'Configure mailbox IMAP variables before completing the BOI form');

  const spamMessages = await moveMatchingSpamToInbox({
    subjects: ['File your mandatory BOI'],
    from: process.env.BOI_EXPECTED_FROM || 'boi@myfloridacorpfilings.com',
    limit: 1,
  });
  const message = spamMessages[0] || await waitForEmail({ subject: 'File your mandatory BOI' });
  const formLink = extractLinkByText(message.html, 'File your BOI');
  expect(formLink).toBeTruthy();
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(pauseMs);

  await page.locator('[name="business_name"]').fill(process.env.BOI_TEST_COMPANY_NAME || 'test My Florida BOI QA');
  await page.waitForTimeout(pauseMs);
  await page.locator('[name="contact_phone"]').fill(process.env.FORM_TEST_PHONE || '3055550100');
  await page.waitForTimeout(pauseMs);
  await page.locator('[name="company_email_visible"]').fill(process.env.MAILBOX_RECIPIENT);
  await page.locator('[name="company_street"]').fill('100 QA Test Street');
  await page.locator('[name="company_city"]').fill('Miami');
  await page.locator('[name="company_state"]').selectOption({ label: 'Florida' });
  await page.locator('[name="company_zip_code"]').fill('33101');
  await page.locator('[name="tax_type"][value="EIN"]').check();
  await page.locator('[name="tax_id"]').fill('123456789');
  await page.locator('[name="incorporation_state"]').selectOption({ label: 'Florida' });
  await page.locator('[name="business_owners_number"]').selectOption('1');
  await page.waitForTimeout(pauseMs);

  await page.locator('[name="business_owners[0[first_name]"]').fill('QA');
  await page.locator('[name="business_owners[0[last_name]"]').fill('Owner');
  await page.locator('[name="business_owners[0[date_birth]"]').fill('1980-01-01');
  await page.locator('[name="business_owners[0[country]"]').selectOption({ label: 'United States' });
  await page.locator('[name="business_owners[0[address]"]').fill('100 QA Test Street');
  await page.locator('[name="business_owners[0[city]"]').fill('Miami');
  await page.locator('[name="business_owners[0[state]"]').selectOption({ label: 'Florida' });
  await page.locator('[name="business_owners[0[zip_code]"]').fill('33101');
  await page.locator('[name="identification_owners[][document_type]"]').selectOption({ label: "State issued driver's license" });
  await page.locator('[name="identification_owners[][document_number]"]').fill('QA1234567');
  await page.locator('#identification_country_0').selectOption({ label: 'United States' });
  await page.locator('#identification_state_0').selectOption({ label: 'Florida' });
  await page.waitForTimeout(pauseMs);

  await page.getByRole('button', { name: /Click to Accept Terms and Submit Form/i }).click();
  await page.waitForTimeout(2000);

  const signatureCanvas = page.locator('canvas:visible').last();
  if (await signatureCanvas.count()) {
    const box = await signatureCanvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box.x + 35, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 35, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(pauseMs);
    const saveButton = page.getByRole('button', { name: 'Save', exact: true });
    if (await saveButton.count()) await saveButton.click();
    await page.waitForTimeout(pauseMs);
  }

  const paymentHeading = page.getByRole('heading', { name: 'Payment' });
  if (!(await paymentHeading.count())) {
    const continueButton = page.getByRole('button', { name: /Continue|Next|Payment/i }).last();
    if (await continueButton.count()) {
      await continueButton.click();
      await page.waitForTimeout(2500);
    }
  }

  await expect(paymentHeading).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-number"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[name="cc-csc"]')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible({ timeout: 20000 });
  console.log('BOI_PAYMENT_READY_FOR_MANUAL_VALIDATION');
});
