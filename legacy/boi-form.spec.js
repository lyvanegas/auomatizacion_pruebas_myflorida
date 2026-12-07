const { test, expect } = require('@playwright/test');

const {
  requiredMailboxConfig,
  moveMatchingSpamToInbox,
  waitForEmail,
  extractLinkByText,
} = require('../../src/email/mailbox');

test('TC-BOI-EMAIL-001: opens BOI email and starts the form flow', async ({ page }) => {
  const pollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 1200);
  test.setTimeout(pollTimeoutMs + 90000);
  test.skip(!requiredMailboxConfig(), 'Configure mailbox IMAP variables before validating the BOI email');

  const spamMessages = await moveMatchingSpamToInbox({
    subjects: ['File your mandatory BOI'],
    from: process.env.BOI_EXPECTED_FROM || 'boi@myfloridacorpfilings.com',
    limit: 1,
  });
  const message = spamMessages[0] || await waitForEmail({ subject: 'File your mandatory BOI' });
  expect(message.subject).toContain('File your mandatory BOI');
  expect(`${message.text}\n${message.html}`).toContain('File your BOI');

  const formLink = extractLinkByText(message.html, 'File your BOI');
  expect(formLink, 'The BOI email must contain a File your BOI link').toBeTruthy();
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(pauseMs);

  await expect(page).toHaveURL(/\/boi\//i);
  await expect(page.locator('body')).toBeVisible();

  const companyName = page.locator('[name="company_name"]');
  if (await companyName.count()) {
    await companyName.fill(process.env.FORM_TEST_COMPANY_NAME || 'test My Florida BOI QA');
    await page.waitForTimeout(pauseMs);
  }

  const companyPhone = page.locator('[name="company_phone"]');
  if (await companyPhone.count()) {
    await companyPhone.fill(process.env.FORM_TEST_PHONE || '3055550100');
    await page.waitForTimeout(pauseMs);
  }

  const terms = page.locator('[name="terms_conditions"]');
  if (await terms.count()) {
    await page.getByText(/I agree to the Terms & Conditions/i).click();
    await page.waitForTimeout(pauseMs);
  }

  await expect(page.locator('input, select, textarea, button').first()).toBeVisible();
  console.log('BOI_FORM_READY_FOR_NEXT_STEP');
});