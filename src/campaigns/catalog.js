const { CAMPAIGNS } = require('../../config/campaigns');

function normalizeCampaignId(value) {
  return String(value || '').trim().toUpperCase();
}

function getCampaignCatalog() {
  return CAMPAIGNS.map((campaign) => ({
    ...campaign,
    id: normalizeCampaignId(campaign.id),
  }));
}

function getCampaignById(id) {
  const normalized = normalizeCampaignId(id);

  return getCampaignCatalog().find((campaign) => campaign.id === normalized) || null;
}

function getCampaignNames() {
  return getCampaignCatalog().map((campaign) => campaign.label);
}

module.exports = {
  normalizeCampaignId,
  getCampaignCatalog,
  getCampaignById,
  getCampaignNames,
};
