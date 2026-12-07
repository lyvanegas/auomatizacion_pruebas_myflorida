const { test, expect } = require('@playwright/test');
const { saveStorageState } = require('../../src/auth/session');
const { openCampaigns } = require('../../src/auth/openCampaigns');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const loginUrl = `${baseUrl.replace(/\/+$/, '')}/login.php`;

test('authenticate once for the MCA, BOI and RENEW flows', async ({ page, context }) => {
  test.skip(!process.env.BASE_URL, 'BASE_URL is required');
  test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'QA_USERNAME and QA_PASSWORD are required');

  await openCampaigns(page, { baseUrl, loginUrl });
  await expect(page.getByRole('link', { name: 'Campaigns', exact: true })).toBeVisible();
  await saveStorageState(context);
});
