const fs = require('node:fs');
const path = require('node:path');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { test, expect } = require('@playwright/test');
const { getDomains } = require('../../config/domains');
const { extractLinkByText, extractLearnMoreLink, extractAnnualReportLink } = require('../../src/email/mailbox');
const { SignaturePage } = require('../../src/forms/SignaturePage');
const { FormPage } = require('../../src/forms/FormPage');
const { sanitizeErrorMessage } = require('../../src/evidence/manifest-reporter');

const boiRunContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'boi-full-run.json');
const renewRunContextPath = path.join(process.cwd(), 'evidence', 'runtime', 'renew-gateway-run.json');
const mailboxFolders = ['[Gmail]/Spam', '[Gmail]/Todos', 'INBOX'];
const paymentGateTimeoutMs = 45000;
const cloudflareWaitMs = Number(process.env.DOMAIN_CLOUDFLARE_WAIT_MS || 120000);
const cloudflareDomain = 'corporatefilingusa.com';
const temporarilyPausedDomains = new Set([cloudflareDomain]);
const configuredDomains = getDomains();
const domains = [
  ...configuredDomains.filter(({ domain }) => domain !== cloudflareDomain),
  ...configuredDomains.filter(({ domain }) => domain === cloudflareDomain),
];
const emailCandidates = { BOI: null, RENEW: null };

function chicagoDayStart() {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
    .filter(({ type }) => type !== 'literal')
    .map(({ type, value }) => [type, Number(value)]));
  const offsetMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  ) - now.getTime();
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day) - offsetMs);
}

function getMailConfig() {
  const required = [
    'MAILBOX_IMAP_HOST',
    'MAILBOX_USER',
    'MAILBOX_PASSWORD',
    'MAILBOX_RECIPIENT',
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Domain matrix requires mailbox configuration: ${missing.join(', ')}`);
  }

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

async function findCampaignEmails({ subjectMatches, from, receivedAfter }) {
  const client = new ImapFlow(getMailConfig());
  const recipient = process.env.MAILBOX_RECIPIENT.toLowerCase();
  const uniqueMessages = new Map();

  await client.connect();
  try {
    for (const folder of mailboxFolders) {
      await client.mailboxOpen(folder, { readOnly: true });
      const messageIds = (await client.search({
        since: new Date(receivedAfter.getTime() - 120000),
      })).reverse();

      for (const messageId of messageIds) {
        const fetched = await client.fetchOne(messageId, { envelope: true });
        const envelope = fetched?.envelope;
        const subject = envelope?.subject || '';
        const receivedAt = envelope?.date ? new Date(envelope.date) : null;
        const recipients = (envelope?.to || [])
          .map(({ address }) => address?.toLowerCase())
          .filter(Boolean);
        const senders = (envelope?.from || [])
          .map(({ address }) => address?.toLowerCase())
          .filter(Boolean);

        if (
          !receivedAt
          || receivedAt < receivedAfter
          || !subjectMatches(subject)
          || !recipients.includes(recipient)
          || (from && !senders.includes(from.toLowerCase()))
        ) {
          continue;
        }

        const key = envelope.messageId || `${folder}:${messageId}`;
        if (uniqueMessages.has(key)) {
          continue;
        }

        const message = await client.fetchOne(messageId, { source: true });
        const parsed = await simpleParser(message.source);
        uniqueMessages.set(key, {
          receivedAt,
          html: parsed.html || '',
          messageId: key,
        });
      }
    }
  } finally {
    if (client.usable) {
      await client.logout();
    }
  }

  return [...uniqueMessages.values()].sort((left, right) =>
    right.receivedAt.getTime() - left.receivedAt.getTime());
}

function extractBoiLink(html) {
  return extractLinkByText(html, 'File your BOI');
}

function extractRenewLink(html) {
  return extractLearnMoreLink(html)
    || extractAnnualReportLink(html)
    || extractLinkByText(html, 'Renew Now')
    || extractLinkByText(html, 'File Now');
}

function replaceFormHost(link, domain, expectedPath) {
  const url = new URL(link);
  if (
    url.protocol !== 'https:'
    || !url.hostname.toLowerCase().startsWith('forms.')
    || !url.searchParams.has('token')
    || !url.pathname.toLowerCase().startsWith(expectedPath)
  ) {
    throw new Error('Email CTA is not a tokenized HTTPS form link for the expected campaign.');
  }

  url.hostname = `forms.${domain}`;
  return url.toString();
}

async function prepareEmails() {
  const dayStart = chicagoDayStart();
  const boiImagePath = process.env.BOI_TEST_ID_IMAGE_PATH;
  if (!boiImagePath || !fs.existsSync(path.resolve(boiImagePath))) {
    throw new Error('BOI_TEST_ID_IMAGE_PATH must point to an approved QA identification image.');
  }
  if (!process.env.MAILBOX_RECIPIENT || !process.env.FORM_TEST_FEI_EIN) {
    throw new Error('MAILBOX_RECIPIENT and FORM_TEST_FEI_EIN are required for the QA form data.');
  }

  const boiMessages = await findCampaignEmails({
    subjectMatches: (subject) => /\bBOI\b|beneficial ownership/i.test(subject),
    from: process.env.BOI_EXPECTED_FROM || 'boi@flcorpfiling.com',
    receivedAfter: dayStart,
  });
  const boiLink = boiMessages.map(({ html }) => extractBoiLink(html)).find(Boolean);
  if (!boiLink) {
    throw new Error('No BOI email with a valid CTA was received today in the configured mailbox.');
  }
  replaceFormHost(boiLink, domains[0].domain, '/boi/');
  emailCandidates.BOI = boiLink;

  if (!fs.existsSync(renewRunContextPath)) {
    throw new Error('No RENEW QA blast context is available for selecting an unused email from today.');
  }
  const renewContext = JSON.parse(fs.readFileSync(renewRunContextPath, 'utf8'));
  const renewSentAfter = new Date(renewContext.sentAfter);
  if (!Number.isFinite(renewSentAfter.getTime())) {
    throw new Error('Saved RENEW QA blast timestamp is invalid.');
  }

  const renewSubjects = (process.env.RENEW_EXPECTED_SUBJECT || 'Annual Report|Renew|Postmark')
    .split('|')
    .map((subject) => subject.trim())
    .filter(Boolean);
  const renewMessages = await findCampaignEmails({
    subjectMatches: (subject) => renewSubjects.some((candidate) => subject.includes(candidate)),
    from: process.env.RENEW_EXPECTED_FROM || process.env.EMAIL_EXPECTED_FROM,
    receivedAfter: renewSentAfter,
  });
  const renewLinks = renewMessages.map(({ html }) => extractRenewLink(html)).filter(Boolean);
  if (!renewLinks.length) {
    throw new Error('No matching RENEW email from the current QA blast is available.');
  }

  replaceFormHost(renewLinks[0], domains[0].domain, '/renew/');
  emailCandidates.RENEW = renewLinks[0];
}

async function pauseForVisualReview(page) {
  const pauseMs = Number(process.env.DOMAIN_MATRIX_VISUAL_PAUSE_MS || 5000);
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

class CloudflareChallengePendingError extends Error {
  constructor(flowName) {
    super(`Cloudflare did not release the ${flowName} form within ${cloudflareWaitMs}ms; case skipped so the matrix can continue.`);
    this.code = 'CLOUDFLARE_CHALLENGE_PENDING';
  }
}

async function openFormAfterSecurityCheck(page, formUrl, fieldSelector, flowName) {
  const response = await page.goto(formUrl, { waitUntil: 'domcontentloaded' });
  const field = page.locator(fieldSelector).first();
  const pageDetails = await page.evaluate(() => ({
    title: document.title,
    text: document.body?.innerText?.slice(0, 1200) || '',
  })).catch(() => ({ title: '', text: '' }));
  const securityChallenge = /cloudflare|verificaci[oó]n de seguridad|security verification|checking your browser|just a moment/i
    .test(`${pageDetails.title}\n${pageDetails.text}`);

  if (response?.status() !== 403 && !securityChallenge) {
    await expect(field).toBeVisible();
    return field;
  }

  console.log(`CLOUDFLARE_MANUAL_VERIFICATION_REQUIRED=${flowName}; complete the challenge in the visible browser; waiting ${cloudflareWaitMs}ms for the form.`);
  try {
    await field.waitFor({ state: 'visible', timeout: cloudflareWaitMs });
  } catch (error) {
    if (page.isClosed()) {
      throw new Error(`Browser page closed while waiting for Cloudflare on ${flowName}; the form was not tested.`);
    }
    if (error.name === 'TimeoutError') {
      throw new CloudflareChallengePendingError(flowName);
    }
    throw error;
  }
  return field;
}

async function continueToPaymentIfAvailable(page) {
  const cardNumber = page
    .locator('[name="card_number"], [name="cc-number"], input[placeholder="0000 000 0000 0000"]')
    .first();
  const continueButton = page.getByRole('button', { name: /Continue|Next|Payment/i }).last();

  await expect.poll(
    async () => (await cardNumber.isVisible()) || (await continueButton.isVisible()),
    {
      timeout: paymentGateTimeoutMs,
      message: 'After saving the signature, payment fields or a continuation button should appear.',
    },
  ).toBeTruthy();

  if (!(await cardNumber.isVisible())) {
    await continueButton.click();
  }

  await expect(cardNumber, 'Payment card field should be visible after continuing from the signature step')
    .toBeVisible({ timeout: paymentGateTimeoutMs });
}

function formTest(name, domain, runForm) {
  test(`${name} form reaches payment gate on ${domain} (no payment)`, async ({ page }) => {
    // Allow a manual challenge window, then skip that case and continue the matrix.
    test.setTimeout(Math.max(180000, cloudflareWaitMs + 180000));
    test.info().annotations.push({ type: 'domain', description: domain });
    test.info().annotations.push({ type: 'payment-safety', description: 'Stops at payment gate; card and CVV remain blank; Pay is not clicked.' });
    test.skip(
      temporarilyPausedDomains.has(domain),
      `Temporarily paused: Cloudflare verification is not releasing the ${name} form.`,
    );
    const formUrl = replaceFormHost(emailCandidates[name], domain, name === 'BOI' ? '/boi/' : '/renew/');
    try {
      await runForm(page, formUrl);
    } catch (error) {
      if (error.code === 'CLOUDFLARE_CHALLENGE_PENDING') {
        try {
          await page.evaluate(() => {
            if (window.location.search) {
              window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
            }
          });
        } catch {
          // Keep the test result as blocked even if the challenge closed the page.
        }
        test.skip(true, error.message);
      }
      try {
        await page.evaluate(() => {
          if (window.location.search) {
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
          }
        });
      } catch (cleanupError) {
        throw new Error(
          `Domain form check failed: ${sanitizeErrorMessage(error.message)}. `
          + `Could not remove query parameters from browser state: ${sanitizeErrorMessage(cleanupError.message)}`,
        );
      }
      throw new Error(sanitizeErrorMessage(error.message));
    }
  });
}

async function fillBoiAndReachGate(page, formUrl) {
  await openFormAfterSecurityCheck(page, formUrl, '#business_owners_number', 'BOI');
  await pauseForVisualReview(page);

  const imagePath = path.resolve(process.env.BOI_TEST_ID_IMAGE_PATH);
  await page.locator('#business_owners_number').selectOption('1');
  await page.locator('#business_name').fill('test -- QA DEMO COMPANY LLC');
  for (const selector of ['#business_email', '#company_email_visible']) {
    const field = page.locator(selector);
    if (await field.isVisible()) {
      await field.fill(process.env.MAILBOX_RECIPIENT);
    }
  }
  await page.locator('#contact_phone').fill(process.env.FORM_TEST_PHONE || '3055550100');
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
  if (await identificationState.isVisible()) {
    await identificationState.selectOption({ label: 'Florida' });
  }

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.locator('#upload_files_box').click();
  await (await fileChooserPromise).setFiles(imagePath);
  await page.locator('#modalCropImage').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('button', { name: 'Use Photo', exact: true }).click();
  const uploadedImage = page.locator('#contedor .container-owners img[ng-src]').first();
  await uploadedImage.waitFor({ state: 'visible', timeout: 60000 });
  await expect.poll(() => uploadedImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await pauseForVisualReview(page);

  const terms = page.locator('.terms');
  await expect(terms).toBeVisible();
  await terms.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await page.getByRole('button', { name: /Click to Accept Terms and Submit Form/i }).click();
  const signaturePage = new SignaturePage(page);
  await signaturePage.drawSignature();
  await pauseForVisualReview(page);
  await signaturePage.saveSignature();
  await continueToPaymentIfAvailable(page);
  const cardNumber = page
    .locator('[name="card_number"], [name="cc-number"], input[placeholder="0000 000 0000 0000"]')
    .first();
  const securityCode = page.locator('[name="security_code"], [name="cc-csc"], input[placeholder="CVV"]').first();
  await expect(cardNumber).toBeVisible({ timeout: paymentGateTimeoutMs });
  await expect(securityCode).toBeVisible({ timeout: paymentGateTimeoutMs });
  await expect(cardNumber).toHaveValue('');
  await expect(securityCode).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible();
  await pauseForVisualReview(page);
}

async function fillRenewAndReachGate(page, formUrl) {
  await openFormAfterSecurityCheck(page, formUrl, 'input[placeholder="Enter FEI/EIN Number"]', 'RENEW');
  await pauseForVisualReview(page);
  const formPage = new FormPage(page);
  await formPage.fillBasicInformation({
    feiEin: process.env.FORM_TEST_FEI_EIN,
    companyPhone: process.env.FORM_TEST_PHONE || '3055550100',
    acceptTerms: false,
  });
  await page.getByRole('button', { name: /Click to Accept Terms and Submit Form/i }).click();
  const signaturePage = new SignaturePage(page);
  await signaturePage.drawSignature();
  await pauseForVisualReview(page);
  await signaturePage.saveSignature();
  await continueToPaymentIfAvailable(page);

  const cardNumber = page.locator('[name="card_number"], [name="cc-number"]').first();
  const securityCode = page.locator('[name="security_code"], [name="cc-csc"]').first();
  await expect(cardNumber).toBeVisible({ timeout: paymentGateTimeoutMs });
  await expect(securityCode).toBeVisible({ timeout: paymentGateTimeoutMs });
  await expect(cardNumber).toHaveValue('');
  await expect(securityCode).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Pay', exact: true })).toBeVisible();
  await pauseForVisualReview(page);
}

test.describe('BOI and RENEW domain form coverage', () => {
  test.describe.configure({ mode: 'default' });
  test.beforeAll(async () => {
    await prepareEmails();
  });

  for (const { domain } of domains) {
    formTest('BOI', domain, fillBoiAndReachGate);
    formTest('RENEW', domain, fillRenewAndReachGate);
  }
});
