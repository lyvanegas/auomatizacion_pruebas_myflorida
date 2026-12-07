const { test, expect } = require('@playwright/test');
const readline = require('node:readline');

const { CampaignPage } = require('../../src/campaigns/CampaignPage');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/$/, '')}/login.php`;
const renewListUrl = `${baseUrl.replace(/\/$/, '')}/renew_list/`;

function askForCredential(label) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(`${label}: `, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

test.describe('Campaigns page flow', () => {
  test('TC-CAMPAIGN-001: after login, the campaigns module loads visibly', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });

    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).toHaveURL(/renew_list\//i, { timeout: 20000 });

    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await expect(page.getByText('Campaigns', { exact: true }).first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Search')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Status')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Type')).toBeVisible({ timeout: 20000 });

    const campaignRows = page.locator('table tbody tr');
    await expect(campaignRows.first()).toBeVisible({ timeout: 20000 });
    await expect(campaignRows).not.toHaveCount(0);

    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) {
      await page.waitForTimeout(visualPauseMs);
    }
  });

  test('TC-MCA-READ-001: filters the Business Revenue MCA campaign without creating a blast', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('TEST');
    await page.getByLabel('Type').selectOption('MCA');
    await page.getByLabel('State').selectOption('FL');

    const campaignRow = page.locator('tr.campaign-row[data-status="TEST"][data-type="MCA"][data-state="FL"]:not(.is-filtered-out)').filter({ hasText: 'Business Revenue' }).first();
    await expect(campaignRow).toBeVisible({ timeout: 20000 });

    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) {
      await page.waitForTimeout(visualPauseMs);
    }
  });

  test('TC-BOI-READ-001: filters the BOI campaign without creating a blast', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('TEST');
    await page.getByLabel('Type').selectOption('BOI');
    await page.getByLabel('State').selectOption('FL');

    const postmarkTab = page.getByRole('button', { name: /^My Florida Postmark/i }).first();
    await expect(postmarkTab).toBeVisible({ timeout: 20000 });
    await postmarkTab.click();

    const campaignRow = page
      .locator('tr.campaign-row[data-status="TEST"][data-type="BOI"][data-state="FL"]:not(.is-filtered-out)')
      .filter({ hasText: 'My Florida Corporate Filings' })
      .filter({ hasText: 'Boi postmark' })
      .first();
    await expect(campaignRow).toBeVisible({ timeout: 20000 });

    const visualPauseMs = Number(process.env.VISUAL_PAUSE_MS || 0);
    if (visualPauseMs > 0) {
      await page.waitForTimeout(visualPauseMs);
    }
  });

  test('TC-CAMPAIGN-002: campaigns page contains the visible filters and list structure', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();

    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await expect(page.getByText('Showing all 83 campaigns')).toBeVisible({ timeout: 20000 });

    await expect(page.getByLabel('Search')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Status')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Type')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('State')).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel('Contact')).toBeVisible({ timeout: 20000 });

    const campaignButtons = page.locator('button');
    await expect(campaignButtons.filter({ hasText: /Business Revenue|Corporate Filing Usa|My Florida|VYAPAY/i }).first()).toBeVisible({ timeout: 20000 });
  });

  test('TC-CAMPAIGN-003: filters by Status, Type and State in the real Campaigns dashboard', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();

    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('GOOD');
    await page.getByLabel('Type').selectOption('MCA');
    await page.getByLabel('State').selectOption('FL');

    await expect(page.getByText(/Showing \d+ of \d+ campaigns/i)).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: /Business Revenue/i })).toBeVisible({ timeout: 20000 });

    const visibleCampaign = page.getByRole('button', { name: /Business Revenue/i }).first();
    await expect(visibleCampaign).toBeVisible({ timeout: 20000 });
  });

  test('TC-CAMPAIGN-004: create the Business Revenue MCA blast from the real dashboard', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.getByPlaceholder('username').fill(username);
    await page.waitForTimeout(700);
    await page.getByPlaceholder('********').fill(password);
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForTimeout(1500);

    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('TEST');
    await page.waitForTimeout(700);
    await page.getByLabel('Type').selectOption('MCA');
    await page.waitForTimeout(700);
    await page.getByLabel('State').selectOption('FL');
    await page.waitForTimeout(1000);

    const businessRevenueRow = page.locator('table tbody tr.campaign-row[data-status="TEST"][data-type="MCA"][data-state="FL"]:not(.is-filtered-out)').filter({ hasText: 'Business Revenue' }).first();
    await expect(businessRevenueRow).toBeVisible({ timeout: 20000 });
    const createBlastLink = businessRevenueRow.locator('a[href*="blast_create.php"]').first();
    await expect(createBlastLink).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1000);
    await createBlastLink.click();
    await page.waitForTimeout(1800);

    await expect(page).toHaveURL(/blast_create\.php/i, { timeout: 20000 });
    await expect(page.getByRole('heading', { name: 'Create Blast' })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Campaign', { exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Data Source', { exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Blast Configuration', { exact: true })).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1200);

    await page.locator('select[name="data_from"]').selectOption('DB');
    await page.waitForTimeout(700);
    await page.locator('select[name="data_type"]').selectOption({ label: 'New' });
    await page.waitForTimeout(700);
    await page.locator('select[name="db_table"]').selectOption('blast_clean');
    await page.waitForTimeout(700);
    await page.locator('select[name="sort"]').selectOption('ASC');
    await page.waitForTimeout(700);
    await page.locator('input[name="quantity"]').fill('1');
    await page.waitForTimeout(700);
    await page.locator('input[name="time_to_send"]').fill('0');
    await page.waitForTimeout(1200);

    await page.getByRole('button', { name: /CREATE BLAST|Create Blast/i }).click();
    await page.waitForTimeout(2500);

    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });
    await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 20000 });
  });

  test('TC-MCA-001: create and start one Business Revenue blast through email handoff', async ({ page }) => {
    const statusTimeoutMs = Number(process.env.BLAST_STATUS_TIMEOUT_MS || 120000);
    const statusPollIntervalMs = Number(process.env.BLAST_STATUS_POLL_INTERVAL_MS || 5000);
    test.setTimeout(statusTimeoutMs + 60000);
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');
    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('TEST');
    await page.getByLabel('Type').selectOption('MCA');
    await page.getByLabel('State').selectOption('FL');

    const campaignRow = page.locator('tr.campaign-row[data-status="TEST"][data-type="MCA"][data-state="FL"]:not(.is-filtered-out)').filter({ hasText: 'Business Revenue' }).first();
    const createBlastLink = campaignRow.locator('a[href*="blast_create.php"]').first();
    const createBlastHref = await createBlastLink.getAttribute('href');
    const campaignId = new URL(createBlastHref, baseUrl).searchParams.get('id');
    expect(campaignId).toMatch(/^[a-f0-9]{24}$/i);
    await createBlastLink.click();
    await expect(page).toHaveURL(/blast_create\.php/i, { timeout: 20000 });

    await page.locator('select[name="data_from"]').selectOption('DB');
    await page.locator('select[name="data_type"]').selectOption('NEW');
    await page.locator('select[name="db_table"]').selectOption('blast_clean');
    await page.locator('select[name="sort"]').selectOption('ASC');
    await page.locator('input[name="quantity"]').fill('1');
    await page.locator('input[name="time_to_send"]').fill('0');
    await page.getByRole('button', { name: /CREATE BLAST|Create Blast/i }).click();
    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

    const candidateRows = page.locator('tbody tr').filter({ hasText: campaignId });
    const newBlastRow = candidateRows.filter({ hasText: 'NEW' }).filter({ hasText: 'LEADS-FL-blast_clean' }).first();
    await expect(newBlastRow).toBeVisible({ timeout: 20000 });
    const blastId = (await newBlastRow.locator('td').nth(14).innerText()).trim();
    expect(blastId).toMatch(/^[a-f0-9]{24}$/i);

    await newBlastRow.getByRole('button', { name: 'Start', exact: true }).click();
    const deadline = Date.now() + statusTimeoutMs;
    let observedStatuses = [];
    let finalRow;

    while (Date.now() < deadline) {
      await page.waitForTimeout(1500);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

      finalRow = page.locator('tbody tr').filter({ hasText: blastId }).first();
      if (!(await finalRow.count())) {
        console.log(`[blast ${blastId}] row not visible after refresh`);
      } else {
        const status = (await finalRow.locator('td').nth(1).innerText()).trim();
        if (observedStatuses[observedStatuses.length - 1] !== status) {
          observedStatuses.push(status);
          console.log(`[blast ${blastId}] status: ${status}`);
        }

        if (status === 'FINISHED') {
          break;
        }
      }

      await page.waitForTimeout(statusPollIntervalMs);
    }

    expect(observedStatuses, `Blast ${blastId} did not reach FINISHED`).toContain('RUNNING');
    expect(observedStatuses, `Blast ${blastId} did not reach FINISHED`).toContain('FINISHED');
    await expect(finalRow).toContainText(blastId);
    await expect(finalRow.locator('td').nth(9)).not.toHaveText('0');
    await expect(finalRow.locator('td').nth(12)).not.toHaveText('');
    await expect(finalRow.locator('td').nth(13)).toBeVisible();
    await expect(finalRow.locator('td').nth(12)).toContainText(/Total enviados|Envío de correos finalizado/i);
    await expect(finalRow.locator('td').nth(11)).toHaveText('');
  });

  test('TC-BOI-001: create and start one My Florida BOI blast', async ({ page }) => {
    const statusTimeoutMs = Number(process.env.BLAST_STATUS_TIMEOUT_MS || 120000);
    const statusPollIntervalMs = Number(process.env.BLAST_STATUS_POLL_INTERVAL_MS || 5000);
    const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS || 1200);
    test.setTimeout(statusTimeoutMs + 60000);
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');
    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(pauseMs);
    await page.getByPlaceholder('username').fill(username);
    await page.waitForTimeout(pauseMs);
    await page.getByPlaceholder('********').fill(password);
    await page.waitForTimeout(pauseMs);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForTimeout(pauseMs);
    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await page.waitForTimeout(pauseMs);
    await expect(page).toHaveURL(/campaigns\.php/i, { timeout: 20000 });

    await page.getByLabel('Status').selectOption('GOOD');
    await page.getByLabel('Type').selectOption('BOI');
    await page.getByLabel('State').selectOption('FL');
    await page.waitForTimeout(pauseMs);

    const campaignRow = page.locator('tr.campaign-row[data-status="GOOD"][data-type="BOI"][data-state="FL"]:not(.is-filtered-out)').filter({ hasText: 'My Florida Corporate Filings' }).first();
    await expect(campaignRow).toBeVisible({ timeout: 20000 });
    const createBlastLink = campaignRow.locator('a[href*="blast_create.php"]').first();
    const campaignId = new URL(await createBlastLink.getAttribute('href'), baseUrl).searchParams.get('id');
    expect(campaignId).toMatch(/^[a-f0-9]{24}$/i);
    await createBlastLink.click();
    await page.waitForTimeout(pauseMs);
    await expect(page).toHaveURL(/blast_create\.php/i, { timeout: 20000 });

    await page.locator('select[name="data_from"]').selectOption('DB');
    await page.locator('select[name="data_type"]').selectOption('NEW');
    await page.locator('select[name="db_table"]').selectOption('blast_clean');
    await page.locator('select[name="sort"]').selectOption('ASC');
    await page.locator('input[name="quantity"]').fill('1');
    await page.locator('input[name="time_to_send"]').fill('0');
    await page.waitForTimeout(pauseMs);
    await page.getByRole('button', { name: /CREATE BLAST|Create Blast/i }).click();
    await page.waitForTimeout(2000);
    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

    const newBlastRow = page.locator('tbody tr').filter({ hasText: campaignId }).filter({ hasText: 'NEW' }).filter({ hasText: 'LEADS-FL-blast_clean' }).first();
    await expect(newBlastRow).toBeVisible({ timeout: 20000 });
    const blastId = (await newBlastRow.locator('td').nth(14).innerText()).trim();
    expect(blastId).toMatch(/^[a-f0-9]{24}$/i);
    console.log(`[BOI] campaignId=${campaignId} blastId=${blastId}`);

    await newBlastRow.getByRole('button', { name: 'Start', exact: true }).click();
    const deadline = Date.now() + statusTimeoutMs;
    const statuses = [];
    let finalRow;
    while (Date.now() < deadline) {
      await page.waitForTimeout(1500);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });
      finalRow = page.locator('tbody tr').filter({ hasText: blastId }).first();
      if (await finalRow.count()) {
        const status = (await finalRow.locator('td').nth(1).innerText()).trim();
        if (statuses[statuses.length - 1] !== status) {
          statuses.push(status);
          console.log(`[BOI ${blastId}] status: ${status}`);
        }
        if (status === 'FINISHED') break;
      } else {
        await page.locator('select[name="status"]').selectOption('FINISHED');
        await page.getByRole('button', { name: 'Filter', exact: true }).click();
        await page.waitForTimeout(1200);
        finalRow = page.locator('tbody tr').filter({ hasText: blastId }).first();
        if (await finalRow.count()) {
          const status = (await finalRow.locator('td').nth(1).innerText()).trim();
          if (statuses[statuses.length - 1] !== status) {
            statuses.push(status);
            console.log(`[BOI ${blastId}] status: ${status}`);
          }
          if (status === 'FINISHED') break;
        }
        await page.locator('select[name="status"]').selectOption('NOT_FINISHED');
        await page.getByRole('button', { name: 'Filter', exact: true }).click();
      }
      await page.waitForTimeout(statusPollIntervalMs);
    }

    expect(statuses).toContain('RUNNING');
    expect(statuses).toContain('FINISHED');
    await expect(finalRow.locator('td').nth(9)).not.toHaveText('0');
    await expect(finalRow.locator('td').nth(12)).toContainText(/Total enviados|Envío de correos finalizado/i);
  });

  test('TC-BLAST-001: validate the blast row by campaign ID', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignId = process.env.BLAST_CAMPAIGN_ID;
    test.skip(!campaignId, 'BLAST_CAMPAIGN_ID is required to identify the real blast safely');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(username);
    await page.getByPlaceholder('********').fill(password);
    await page.getByRole('button', { name: 'Login' }).click();

    await page.getByRole('link', { name: 'Blasts', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

    const blastRow = page.locator('tbody tr').filter({ hasText: campaignId }).first();
    await expect(blastRow).toBeVisible({ timeout: 20000 });
    await expect(blastRow).toContainText(campaignId);

    for (const [variable, label] of [
      ['BLAST_STATUS', 'status'],
      ['BLAST_PROVIDER', 'provider'],
      ['BLAST_SENDER_EMAIL', 'sender email'],
      ['BLAST_TYPE', 'type'],
    ]) {
      if (process.env[variable]) {
        await expect(blastRow, `Expected blast ${label} to match ${variable}`).toContainText(process.env[variable]);
      }
    }
  });

  test('TC-BLAST-002: start the Business Revenue blast by campaign ID', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignId = process.env.BLAST_CAMPAIGN_ID;
    test.skip(!campaignId, 'BLAST_CAMPAIGN_ID is required to identify the real blast safely');

    const username = process.env.QA_USERNAME || await askForCredential('Enter QA_USERNAME');
    const password = process.env.QA_PASSWORD || await askForCredential('Enter QA_PASSWORD');

    test.skip(!username || !password, 'Both credentials are required to run the real login flow');

    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.getByPlaceholder('username').fill(username);
    await page.waitForTimeout(700);
    await page.getByPlaceholder('********').fill(password);
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForTimeout(1800);

    await page.getByRole('link', { name: 'Blasts', exact: true }).click();
    await page.waitForTimeout(1500);
    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });

    const blastRow = page.locator('tbody tr').filter({ hasText: campaignId }).first();
    await expect(blastRow).toBeVisible({ timeout: 20000 });
    await expect(blastRow).toContainText(campaignId);
    await expect(blastRow).toContainText('MCA');
    await expect(blastRow).toContainText('EMAIL');

    const startButton = blastRow.getByRole('button', { name: 'Start', exact: true });
    if (await startButton.count()) {
      await expect(startButton).toBeVisible({ timeout: 20000 });
      await page.waitForTimeout(1200);
      await startButton.click();
      await page.waitForTimeout(5000);
    }

    await expect(page.getByRole('heading', { name: 'Blasts List' })).toBeVisible({ timeout: 20000 });
    const startedBlastRow = page.locator('tbody tr').filter({ hasText: campaignId }).first();
    await expect(startedBlastRow).toBeVisible({ timeout: 20000 });
    await expect(startedBlastRow).toContainText(campaignId);
    await expect(startedBlastRow).toContainText('RUNNING');
    await expect(startedBlastRow.getByRole('button', { name: 'Pause', exact: true })).toBeVisible({ timeout: 20000 });
  });
});
