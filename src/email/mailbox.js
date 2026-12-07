const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

function requiredMailboxConfig() {
  return Boolean(
    process.env.MAILBOX_IMAP_HOST
      && process.env.MAILBOX_USER
      && process.env.MAILBOX_PASSWORD
      && process.env.MAILBOX_RECIPIENT,
  );
}

function mailboxConfig() {
  return {
    host: process.env.MAILBOX_IMAP_HOST,
    port: Number(process.env.MAILBOX_IMAP_PORT || 993),
    secure: process.env.MAILBOX_IMAP_SECURE !== 'false',
    auth: {
      user: process.env.MAILBOX_USER,
      pass: process.env.MAILBOX_PASSWORD,
    },
    logger: false,
  };
}

function extractLearnMoreLink(html) {
  const matches = String(html || '').match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?Learn\s*More[\s\S]*?<\/a>/i);
  return matches ? matches[1] : null;
}

function extractAnnualReportLink(html) {
  const matches = String(html || '').match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?\bFile\s+Your\s+(?:\d{4}\s+)?Annual\s+Report\b[\s\S]*?<\/a>/i);
  return matches ? matches[1] : null;
}

function extractLinkByText(html, text) {
  const escapedText = String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const expression = new RegExp(`<a\\b[^>]*href=["']([^"']+)["'][^>]*>[\\s\\S]*?${escapedText}[\\s\\S]*?<\\/a>`, 'i');
  const matches = String(html || '').match(expression);
  return matches ? matches[1] : null;
}

async function waitForEmail({
  subject,
  recipient = process.env.MAILBOX_RECIPIENT,
  from,
  receivedAfter,
  folders,
  timeoutMs = Number(process.env.EMAIL_POLL_TIMEOUT_MS || 120000),
  intervalMs = Number(process.env.EMAIL_POLL_INTERVAL_MS || 10000),
  markAsRead = false,
}) {
  if (!requiredMailboxConfig()) {
    throw new Error('MAILBOX_IMAP_HOST, MAILBOX_USER, MAILBOX_PASSWORD and MAILBOX_RECIPIENT are required');
  }

  const client = new ImapFlow(mailboxConfig());
  const deadline = Date.now() + timeoutMs;
  const mailboxFolders = (folders || process.env.MAILBOX_FOLDERS || `${process.env.MAILBOX_FOLDER || 'INBOX'},[Gmail]/Todos`)
    .split(',')
    .map((folder) => folder.trim())
    .filter(Boolean);
  const subjects = Array.isArray(subject) ? subject : [subject];

  await client.connect();
  try {
    while (Date.now() < deadline) {
      for (const folder of mailboxFolders) {
        await client.mailboxOpen(folder, { readOnly: !markAsRead });
        const since = receivedAfter
          ? new Date(new Date(receivedAfter).getTime() - 120000)
          : new Date(Date.now() - timeoutMs - 60000);
        const messageIds = await client.search({ since });

        for (const messageId of messageIds.reverse()) {
          const message = await client.fetchOne(messageId, { source: true, envelope: true });
          const parsed = await simpleParser(message.source);
          const parsedSubject = parsed.subject || '';
          const recipients = parsed.to?.value?.map((entry) => entry.address) || [];
          const senders = parsed.from?.value?.map((entry) => entry.address) || [];
          const messageDate = parsed.date ? new Date(parsed.date) : null;
          const dateMatches = !receivedAfter || !messageDate || messageDate >= new Date(receivedAfter - 120000);
          const senderMatches = !from || senders.includes(from);

          if (subjects.some((candidate) => parsedSubject.includes(candidate)) && recipients.includes(recipient) && senderMatches && dateMatches) {
            return {
              subject: parsedSubject,
              from: parsed.from?.value?.[0]?.address || '',
              to: recipients,
              text: parsed.text || '',
              html: parsed.html || '',
              receivedAt: parsed.date,
            };
          }
        }
      }

      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  } finally {
    await client.logout().catch(() => {});
  }

  throw new Error(`Email with subject "${subjects.join(' or ')}" was not received within ${timeoutMs} ms`);
}

async function moveMatchingSpamToInbox({
  subjects,
  recipient = process.env.MAILBOX_RECIPIENT,
  from,
  receivedAfter,
  limit = Number(process.env.EMAIL_SPAM_LIMIT || 10),
}) {
  if (!requiredMailboxConfig()) {
    throw new Error('MAILBOX_IMAP_HOST, MAILBOX_USER, MAILBOX_PASSWORD and MAILBOX_RECIPIENT are required');
  }

  const expectedSubjects = Array.isArray(subjects) ? subjects : [subjects];
  const client = new ImapFlow(mailboxConfig());
  const matches = [];

  await client.connect();
  try {
    await client.mailboxOpen('[Gmail]/Spam', { readOnly: false });
    const messageIds = await client.search({
      since: receivedAfter
        ? new Date(new Date(receivedAfter).getTime() - 120000)
        : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });

    for (const messageId of messageIds.reverse()) {
      if (matches.length >= limit) break;

      const message = await client.fetchOne(messageId, { source: true });
      const parsed = await simpleParser(message.source);
      const parsedSubject = parsed.subject || '';
      const recipients = parsed.to?.value?.map((entry) => entry.address) || [];
      const senders = parsed.from?.value?.map((entry) => entry.address) || [];
      const messageDate = parsed.date ? new Date(parsed.date) : null;
      const dateMatches = !receivedAfter || !messageDate || messageDate >= new Date(receivedAfter - 120000);
      const subjectMatches = expectedSubjects.some((candidate) => parsedSubject.includes(candidate));
      const recipientMatches = recipients.includes(recipient);
      const senderMatches = !from || senders.includes(from);

      if (subjectMatches && recipientMatches && senderMatches && dateMatches) {
        matches.push({
          id: messageId,
          subject: parsedSubject,
          from: senders[0] || '',
          to: recipients,
          text: parsed.text || '',
          html: parsed.html || '',
          receivedAt: parsed.date,
        });
        
        if (markAsRead) {
          await client.messageFlagsAdd(messageId, ['\\Seen']);
        }

        await client.messageMove(messageId, 'INBOX');
      }
    }
  } finally {
    await client.logout().catch(() => {});
  }
  
  return matches;
}

module.exports = {
  requiredMailboxConfig,
  waitForEmail,
  moveMatchingSpamToInbox,
  extractLearnMoreLink,
  extractAnnualReportLink,
  extractLinkByText,
};
