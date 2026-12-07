const { test, expect } = require('@playwright/test');
const {
  normalizeCampaignId,
  getCampaignCatalog,
  getCampaignById,
  getCampaignNames,
} = require('../../src/campaigns');

test.describe('Campaigns helpers unit tests', () => {
  test('normalizeCampaignId trims and uppercases values', () => {
    expect(normalizeCampaignId('  mca  ')).toBe('MCA');
    expect(normalizeCampaignId('boi')).toBe('BOI');
  });

  test('getCampaignCatalog returns all campaigns in the catalog', () => {
    const catalog = getCampaignCatalog();

    expect(Array.isArray(catalog)).toBe(true);
    expect(catalog.length >= 3).toBe(true);
    expect(catalog.map((campaign) => campaign.id)).toEqual(['MCA', 'BOI', 'RENEW']);
  });

  test('getCampaignById finds a campaign by id', () => {
    const campaign = getCampaignById('boi');

    expect(campaign).toBeTruthy();
    expect(campaign.id).toBe('BOI');
    expect(campaign.label).toBe('My Florida — BOI');
  });

  test('getCampaignNames exposes campaign labels', () => {
    const names = getCampaignNames();

    expect(names).toEqual([
      'Business Revenue — MCA',
      'My Florida — BOI',
      'My Florida Postmark — RENEW',
    ]);
  });
});
