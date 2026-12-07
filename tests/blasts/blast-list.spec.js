const { test, expect } = require('@playwright/test');
const { BlastPage } = require('../../src/blasts/BlastPage');

const baseUrl = process.env.BASE_URL || 'http://localhost:5070/mfrd4dnn1n';
const blastsListUrl = `${baseUrl.replace(/\/$/, '')}/blasts_list.php`;

test.describe('Blasts list flow', () => {
  test('TC-BLAST-001: blasts list page loads and headings are visible', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const blastPage = new BlastPage(page);
    await blastPage.openBlastsList(blastsListUrl);
    await blastPage.expectBlastsListVisible();
  });

  test('TC-BLAST-002: validates blast row by campaign ID if present', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL is not configured; the test is intentionally skipped until a real target URL is available');

    const campaignId = process.env.BLAST_CAMPAIGN_ID;
    test.skip(!campaignId, 'BLAST_CAMPAIGN_ID is required to identify a specific blast');

    const blastPage = new BlastPage(page);
    await blastPage.openBlastsList(blastsListUrl);
    await blastPage.expectBlastsListVisible();

    const blastRow = blastPage.getBlastRowByCampaignId(campaignId);
    await expect(blastRow).toBeVisible({ timeout: 20000 });
  });
});
