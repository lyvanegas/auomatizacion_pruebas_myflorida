const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

/**
 * Connects to an IMAP mailbox using credentials from environment variables and
 * searches for the most recent message that matches the given criteria.
 *
 * @param {Object} options
 * @param {string} options.subject - Expected subject (exact match or RegExp string).
 * @param {string} [options.from] - Expected sender email address (optional).
 * @param {number} [options.timeoutMs=120000] - Maximum time to wait for the email.
 * @param {number} [options.pollIntervalMs=10000] - Interval between mailbox checks.
 * @returns {Promise<Object>} Resolves with the parsed email object (mailparser format).
 */
async function waitForEmail({ subject, from, timeoutMs = 120000, pollIntervalMs = 10000 }) {
  const client = new ImapFlow({
    host: process.env.MAILBOX_IMAP_HOST,
    port: Number(process.env.MAILBOX_IMAP_PORT || 993),
    secure: process.env.MAILBOX_IMAP_SECURE !== 'false',
    auth: {
      user: process.env.MAILBOX_USER,
      pass: process.env.MAILBOX_PASSWORD,
    },
  });

  const deadline = Date.now() + timeoutMs;

  await client.connect();
  try {
    await client.mailboxOpen(process.env.MAILBOX_FOLDER || 'INBOX');
    while (Date.now() < deadline) {
      // Search for all recent messages (UIDs are ordered, highest = newest)
      const messages = await client.search({ recent: true }, { uid: true, envelope: true, source: true });
      // Iterate from newest to oldest
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i];
        const parsed = await simpleParser(msg.source);
        const subjectMatch = typeof subject === 'string' ? parsed.subject === subject : subject.test(parsed.subject);
        const fromMatch = from ? parsed.from && parsed.from.value.some(v => v.address === from) : true;
        if (subjectMatch && fromMatch) {
          return parsed;
        }
      }
      // No match yet, wait and retry
      await new Promise(r => setTimeout(r, pollIntervalMs));
    }
    throw new Error('Timeout waiting for expected email');
  } finally {
    await client.logout();
  }
}

function requiredMailboxConfig() {
  return !!process.env.MAILBOX_IMAP_HOST && !!process.env.MAILBOX_USER && !!process.env.MAILBOX_PASSWORD;
}

module.exports = { waitForEmail, requiredMailboxConfig };
