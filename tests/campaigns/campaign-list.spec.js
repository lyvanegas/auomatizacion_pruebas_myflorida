const { test, expect } = require('@playwright/test');
const { CampaignPage } = require('../../src/campaigns/CampaignPage');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const campaignListUrl = `${baseUrl.replace(/\/$/, '')}/renew_list/`;

test.describe('Campaign list flow', () => {
  test('TC-CAMPAIGN-001: campaign list page loads and components are visible', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignPage = new CampaignPage(page);
    await campaignPage.openCampaignList(campaignListUrl);
    await campaignPage.expectCampaignListVisible();
    await campaignPage.waitForCampaignTable();
  });

  test('TC-CAMPAIGN-002: campaign list exposes campaign entries', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignPage = new CampaignPage(page);
    await campaignPage.openCampaignList(campaignListUrl);
    await campaignPage.waitForCampaignTable();

    const rows = page.locator('table tbody tr');
    await expect(rows.first()).toBeVisible({ timeout: 20000 });
  });

  test('TC-CAMPAIGN-003: filter campaigns by Status, Type and State via CampaignPage', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignPage = new CampaignPage(page);
    await campaignPage.openCampaignList(campaignListUrl);
    await campaignPage.waitForCampaignTable();

    await campaignPage.filterCampaigns({ status: 'TEST', type: 'MCA', state: 'FL' });
    const mcaRow = campaignPage.getCampaignRow({ status: 'TEST', type: 'MCA', name: 'Business Revenue' });
    await expect(mcaRow).toBeVisible({ timeout: 20000 });
  });
});
