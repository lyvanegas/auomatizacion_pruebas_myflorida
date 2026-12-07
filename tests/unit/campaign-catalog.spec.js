const { test, expect } = require('@playwright/test');
const { getCampaignCatalog, getCampaignById, getCampaignNames } = require('../../src/campaigns');

test.describe('Campaign catalog unit tests', () => {
  test('TC-CAT-001: loads the campaign catalog with the expected structure', () => {
    const catalog = getCampaignCatalog();

    expect(Array.isArray(catalog)).toBe(true);
    expect(catalog.length).toBe(3);

    expect(
      catalog.map((campaign) => ({
        id: campaign.id,
        label: campaign.label,
      }))
    ).toEqual([
      { id: 'MCA', label: 'Business Revenue — MCA' },
      { id: 'BOI', label: 'My Florida — BOI' },
      { id: 'RENEW', label: 'My Florida Postmark — RENEW' },
    ]);
  });

  test('TC-CAT-002: finds a campaign by id using a case-insensitive lookup', () => {
    const campaign = getCampaignById('boi');

    expect(campaign).toBeTruthy();
    expect(campaign.id).toBe('BOI');
    expect(campaign.label).toBe('My Florida — BOI');
    expect(campaign.workflow).toBe('campaign, email, form, signature, payment-ready');
  });

  test('TC-CAT-003: returns all labels in the expected order', () => {
    const names = getCampaignNames();

    expect(names).toEqual([
      'Business Revenue — MCA',
      'My Florida — BOI',
      'My Florida Postmark — RENEW',
    ]);
  });
});
