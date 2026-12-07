const { test, expect } = require('@playwright/test');

const {
  requiredMailboxConfig,
  waitForEmail,
  extractLearnMoreLink,
} = require('../../src/email/mailbox');

test('TC-FORM-001: opens the form from the received Learn More email link', async ({ page }) => {
  const pollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  test.setTimeout(pollTimeoutMs + 60000);
  test.skip(!requiredMailboxConfig(), 'Configure mailbox IMAP variables before opening the form link');

  const subjects = (process.env.EMAIL_EXPECTED_SUBJECT || 'Is Your Personal Credit Funding Your Business?|Build Business Credit')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);
  const message = await waitForEmail({ subject: subjects });
  const formLink = extractLearnMoreLink(message.html);

  expect(formLink, 'The received email must contain a Learn More link').toBeTruthy();
  await page.goto(formLink, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/https?:\/\//i);
  await expect(page.locator('body')).toBeVisible();
  await expect(page.locator('input, select, textarea, button').first()).toBeVisible({ timeout: 20000 });
});