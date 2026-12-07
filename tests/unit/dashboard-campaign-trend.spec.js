const fs = require('node:fs/promises');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

function getWeekDate(dayOffset) {
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [year, month, day] = todayKey.split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const date = new Date(Date.UTC(year, month - 1, day - daysSinceMonday + dayOffset));
  const dayLabel = String(date.getUTCDate()).padStart(2, '0');
  const monthLabel = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${dayLabel}/${monthLabel}/${date.getUTCFullYear()}`;
}

function getCurrentWeekLabels() {
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [year, month, day] = todayKey.split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, day - daysSinceMonday + index));
    const parts = new Intl.DateTimeFormat('es-CO', {
      timeZone: 'UTC',
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]));
    return `${values.weekday} ${values.day}/${values.month}`;
  });
}

test('shows daily BOI and RENEW RUNNING quantities with weekday labels for the current week', async ({ page }) => {
  const htmlPath = path.join(__dirname, '../../dashboard/index.html');
  const appPath = path.join(__dirname, '../../dashboard/app.js');
  const html = (await fs.readFile(htmlPath, 'utf8')).replace('<script src="/app.js" defer></script>', '');
  const dashboardData = {
    generatedAt: new Date().toISOString(),
    warnings: [],
    latestMatrix: null,
    matrixHistory: [],
    latestWeekly: null,
    weeklyHistory: [],
    trends: { daily: [], weekly: [] },
  };
  const weeklyBlasts = {
    updatedAt: new Date().toISOString(),
    records: [
      { type: 'BOI MS', status: 'RUNNING', quantity: '125,000', createdAt: getWeekDate(0) },
      { type: 'RENEW', status: 'RUNNING', quantity: '130,000', createdAt: getWeekDate(0) },
      { type: 'BOI FL', status: 'RUNNING', quantity: '240,000', createdAt: getWeekDate(1) },
      { type: 'RENEW', status: 'RUNNING', quantity: '254,506', createdAt: getWeekDate(1) },
      { type: 'BOI TX', status: 'RUNNING', quantity: '200,000', createdAt: getWeekDate(2) },
      { type: 'RENEW WA', status: 'RUNNING', quantity: '180,000', createdAt: getWeekDate(2) },
      { type: 'BOI FL', status: 'SENT', quantity: '999,999', createdAt: getWeekDate(1) },
      { type: 'MCA', status: 'RUNNING', quantity: '50,000', createdAt: getWeekDate(1) },
    ],
  };

  await page.setContent(html);
  await page.evaluate(({ dashboardData: localData, weeklyBlasts: blastData }) => {
    window.fetch = async (input) => {
      const url = String(input);
      const data = url.includes('/api/dashboard')
        ? localData
        : url.includes('/api/blasts/weekly')
          ? blastData
          : url.includes('/api/manual-checks')
            ? { records: [] }
            : { records: [], updatedAt: new Date().toISOString() };
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
  }, { dashboardData, weeklyBlasts });

  await page.addScriptTag({ path: appPath });

  const chart = page.locator('#campaign-trend-chart');
  await expect(chart.locator('svg')).toBeVisible();
  const barTitles = await chart.locator('.campaign-trend-bar title').allTextContents();
  const dayLabels = await chart.locator('.campaign-trend-date').allTextContents();
  expect(dayLabels).toEqual(getCurrentWeekLabels());
  expect(barTitles).toEqual(expect.arrayContaining([
    expect.stringContaining('BOI · 125.000 destinatarios'),
    expect.stringContaining('RENEW · 130.000 destinatarios'),
    expect.stringContaining('BOI · 240.000 destinatarios'),
    expect.stringContaining('RENEW · 254.506 destinatarios'),
    expect.stringContaining('BOI · 200.000 destinatarios'),
    expect.stringContaining('RENEW · 180.000 destinatarios'),
  ]));
  expect(barTitles.some((title) => title.includes('999.999'))).toBe(false);
  expect(barTitles.some((title) => title.includes('50.000'))).toBe(false);
  await expect(chart.locator('.campaign-trend-legend')).toContainText('BOI');
  await expect(chart.locator('.campaign-trend-legend')).toContainText('RENEW');
});
