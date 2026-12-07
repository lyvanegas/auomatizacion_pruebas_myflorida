const { test, expect } = require('@playwright/test');

const { requiredMailboxConfig, moveMatchingSpamToInbox, waitForEmail } = require('../../src/email/mailbox');

test('TC-EMAIL-002: moves matching test emails out of Spam and validates content', async () => {
  test.setTimeout(90000);
  test.skip(!requiredMailboxConfig(), 'Configure mailbox IMAP variables before reviewing Spam automatically');

  const subjects = (process.env.EMAIL_EXPECTED_SUBJECT || 'Is Your Personal Credit Funding Your Business?|Build Business Credit')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);
  const messages = await moveMatchingSpamToInbox({
    subjects,
    from: process.env.EMAIL_EXPECTED_FROM || 'info@revbizus.com',
  });

  if (!messages.length) {
    messages.push(await waitForEmail({
      subject: subjects,
      timeoutMs: Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000),
    }));
  }

  for (const message of messages) {
    expect(message.to).toContain(process.env.MAILBOX_RECIPIENT);
    expect(subjects.some((subject) => message.subject.includes(subject))).toBeTruthy();
    expect(`${message.text}\n${message.html}`).toContain('Learn More');
  }
});