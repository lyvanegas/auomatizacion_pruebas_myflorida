const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, waitForEmail } = require('../../src/email/mailbox');

test('TC-EMAIL-001: waits for and validates the Business Credit email', async () => {
  const pollTimeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000);
  test.setTimeout(pollTimeoutMs + 30000);
  test.skip(!requiredMailboxConfig(), 'Configure MAILBOX_IMAP_HOST, MAILBOX_USER, MAILBOX_PASSWORD and MAILBOX_RECIPIENT to validate email delivery');

  const expectedSubjects = (process.env.EMAIL_EXPECTED_SUBJECT || 'Is Your Personal Credit Funding Your Business?')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);
  const message = await waitForEmail({
    subject: expectedSubjects,
  });

  expect(message.to).toContain(process.env.MAILBOX_RECIPIENT);
  expect(expectedSubjects.some((subject) => message.subject.includes(subject))).toBeTruthy();
  expect(`${message.text}\n${message.html}`).toContain('Learn More');
});
