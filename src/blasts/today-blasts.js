require('dotenv').config({ quiet: true });

const { chromium } = require('playwright');

const TIME_ZONE = 'America/Bogota';

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

function getTodayParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]));
}

function parseDisplayedDate(value) {
  const match = String(value || '').match(/^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return null;

  let year;
  let month;
  let day;
  if (match[1].length === 4) {
    [, year, month, day] = match;
  } else {
    const first = Number(match[1]);
    const second = Number(match[2]);
    year = match[3];
    if (first > 12) [day, month] = [match[1], match[2]];
    else if (second > 12) [month, day] = [match[1], match[2]];
    else [day, month] = [match[1], match[2]];
  }

  const result = { year: String(year).padStart(4, '0'), month: String(month).padStart(2, '0'), day: String(day).padStart(2, '0') };
  const check = new Date(Date.UTC(Number(result.year), Number(result.month) - 1, Number(result.day)));
  if (check.getUTCFullYear() !== Number(result.year)
    || check.getUTCMonth() + 1 !== Number(result.month)
    || check.getUTCDate() !== Number(result.day)) return null;
  return result;
}

function isToday(value, todayParts = getTodayParts()) {
  const parsed = parseDisplayedDate(value);
  return Boolean(parsed && parsed.year === todayParts.year && parsed.month === todayParts.month && parsed.day === todayParts.day);
}

function getDateKey(value) {
  const parsed = parseDisplayedDate(value);
  return parsed ? `${parsed.year}-${parsed.month}-${parsed.day}` : null;
}

function getDateKeyDaysAgo(date, days) {
  const parts = getTodayParts(date);
  const value = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) - days));
  return value.toISOString().slice(0, 10);
}

function getColumnIndex(headers, aliases) {
  return headers.findIndex((header) => aliases.includes(normalizeHeader(header)));
}

async function runAndWaitForNavigation(page, action) {
  const navigation = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 8000 }).catch(() => null);
  await action();
  await navigation;
}

async function readBlastTableSnapshot(page) {
  const table = page.locator('table').first();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
      await table.waitFor({ state: 'visible', timeout: 20000 });
      return await table.evaluate((element) => ({
        headers: [...element.querySelectorAll('thead th')].map((header) => header.innerText.trim()),
        rows: [...element.querySelectorAll('tbody tr')]
          .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim()))
          .filter((cells) => cells.length > 1),
      }));
    } catch (error) {
      if (!/execution context was destroyed|navigation/i.test(error.message) || attempt === 3) throw error;
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForTimeout(500);
    }
  }
  return { headers: [], rows: [] };
}

function getCampaignMetadata(headers, rows) {
  const domainIndex = getColumnIndex(headers, ['DOMAIN']);
  const stateIndex = getColumnIndex(headers, ['STATE']);
  const campaigns = new Map();

  for (const row of rows) {
    const id = row.createBlastId;
    if (!id) continue;
    campaigns.set(id, {
      domain: domainIndex >= 0 ? row.cells[domainIndex] || null : null,
      state: row.state || (stateIndex >= 0 ? row.cells[stateIndex] || null : null),
    });
  }
  return campaigns;
}

async function readCampaignMetadata(page) {
  const table = page.locator('table').first();
  await table.waitFor({ state: 'visible', timeout: 20000 });
  const headers = (await table.locator('thead th').allInnerTexts()).map((header) => header.trim());
  const idIndex = getColumnIndex(headers, ['ID']);
  const rows = [];
  const campaignRows = page.locator('tr.campaign-row');

  for (let index = 0; index < await campaignRows.count(); index += 1) {
    const row = campaignRows.nth(index);
    const cells = (await row.locator('td').allInnerTexts()).map((cell) => cell.trim());
    const links = await row.locator('a[href*="blast_create.php"]').evaluateAll((anchors) => anchors.map((anchor) => anchor.href));
    const createBlastId = links.map((href) => {
      try { return new URL(href).searchParams.get('id'); } catch { return null; }
    }).find(Boolean);
    rows.push({
      cells,
      createBlastId: createBlastId || (idIndex >= 0 ? cells[idIndex] : null),
      state: await row.getAttribute('data-state'),
    });
  }

  return getCampaignMetadata(headers, rows);
}

async function applyBlastFilters(page) {
  const pageSizeFilter = page.locator('select').filter({ has: page.locator('option[value="500"]') }).first();
  if (await pageSizeFilter.count() && await pageSizeFilter.inputValue() !== '500') {
    await runAndWaitForNavigation(page, () => pageSizeFilter.selectOption('500'));
    await page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
  }

  const statusFilter = page.locator('select[name="status"]');
  if (!(await statusFilter.count())) throw new Error('No se encontró el filtro de estado de blasts.');
  const allOptionExists = await statusFilter.locator('option').evaluateAll((options) =>
    options.some((option) => option.textContent.trim().toLowerCase() === 'all'));
  if (!allOptionExists) throw new Error('La lista de blasts no ofrece la opción All.');
  if (await statusFilter.inputValue() !== '') await statusFilter.selectOption({ label: 'All' });

  const filterButton = page.getByRole('button', { name: 'Filter', exact: true });
  await filterButton.waitFor({ state: 'visible', timeout: 10000 });
  await runAndWaitForNavigation(page, () => filterButton.click());
  await page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(600);
  if (await statusFilter.inputValue() !== '') {
    throw new Error('No se pudo aplicar el filtro All a la lista de blasts.');
  }
}

async function readBlastRowsFromActiveTab(page, campaigns, shouldInclude) {
  const { headers, rows } = await readBlastTableSnapshot(page);
  const indices = {
    status: getColumnIndex(headers, ['STATUS']),
    type: getColumnIndex(headers, ['TYPE']),
    dataFrom: getColumnIndex(headers, ['DATA FROM']),
    quantity: getColumnIndex(headers, ['CANTIDAD', 'QUANTITY']),
    createdAt: getColumnIndex(headers, ['CREATED', 'CREATED AT', 'FECHA']),
    blastId: getColumnIndex(headers, ['ID BLAST', 'BLAST ID']),
    campaignId: getColumnIndex(headers, ['CAMPAÑA ID', 'CAMPANA ID', 'CAMPAIGN ID']),
  };
  if (Object.values(indices).some((index) => index < 0)) {
    throw new Error('La lista de blasts no mostró todos los encabezados requeridos.');
  }

  return rows
    .filter((cells) => shouldInclude({
      status: String(cells[indices.status] || '').trim().toUpperCase(),
      createdAt: cells[indices.createdAt],
    }))
    .map((cells) => {
      const campaignId = cells[indices.campaignId];
      const campaign = campaigns.get(campaignId) || {};
      return {
        blastId: cells[indices.blastId],
        campaignId,
        domain: campaign.domain,
        status: cells[indices.status],
        state: campaign.state,
        type: cells[indices.type],
        dataFrom: cells[indices.dataFrom],
        quantity: cells[indices.quantity],
        createdAt: cells[indices.createdAt],
      };
    });
}

async function readTodayRunningRowsFromActiveTab(page, campaigns, todayParts) {
  return readBlastRowsFromActiveTab(page, campaigns, ({ status, createdAt }) =>
    status === 'RUNNING' && isToday(createdAt, todayParts));
}

async function loadBlasts({ now = new Date(), days = 1, runningOnly = false } = {}) {
  const baseUrl = process.env.BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl || !process.env.QA_USERNAME || !process.env.QA_PASSWORD) {
    return {
      records: [],
      updatedAt: now.toISOString(),
      warning: 'Configura BASE_URL, QA_USERNAME y QA_PASSWORD para consultar los blasts.',
    };
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}/login.php`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
    await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
    await page.getByRole('button', { name: 'Login' }).click();

    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
    await page.waitForURL(/campaigns\.php/i, { timeout: 20000 });
    const campaigns = await readCampaignMetadata(page);

    await page.getByRole('link', { name: 'Blasts', exact: true }).click();
    await page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
    const firstDate = getDateKeyDaysAgo(now, days - 1);
    const ownerTabs = page.locator('.owner-tab');
    const tabCount = await ownerTabs.count();
    if (!tabCount) throw new Error('No se encontraron pestañas de campañas en la lista de blasts.');
    await applyBlastFilters(page);
    const recordsByBlastId = new Map();

    for (let index = 0; index < tabCount; index += 1) {
      const tab = ownerTabs.nth(index);
      const tabName = (await tab.innerText()).trim();
      const activeTabName = (await page.locator('.owner-tab.active').innerText()).trim();
      if (activeTabName !== tabName) {
        await runAndWaitForNavigation(page, () => ownerTabs.nth(index).click());
      }
      await page.waitForFunction((name) => document.querySelector('.owner-tab.active')?.innerText.trim() === name, tabName);
      await page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
      await page.waitForTimeout(1200);
      const tabRecords = await readBlastRowsFromActiveTab(page, campaigns, ({ status, createdAt }) => {
        const dateKey = getDateKey(createdAt);
        return Boolean(dateKey && dateKey >= firstDate && (!runningOnly || status === 'RUNNING'));
      });
      for (const record of tabRecords) {
        const key = record.blastId || `${record.campaignId}:${record.createdAt}:${record.type}:${record.dataFrom}:${record.quantity}`;
        recordsByBlastId.set(key, record);
      }
    }

    const records = [...recordsByBlastId.values()]
      .map(({ blastId, campaignId, ...record }) => record)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    return { records, updatedAt: now.toISOString(), timeZone: TIME_ZONE, days };
  } finally {
    await browser.close();
  }
}

async function loadTodayRunningBlasts({ now = new Date() } = {}) {
  return loadBlasts({ now, days: 1, runningOnly: true });
}

async function loadWeeklyBlasts({ now = new Date() } = {}) {
  return loadBlasts({ now, days: 7 });
}

module.exports = {
  getDateKey,
  isToday,
  loadTodayRunningBlasts,
  loadWeeklyBlasts,
  parseDisplayedDate,
};
