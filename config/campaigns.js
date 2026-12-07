const CAMPAIGNS = [
  {
    id: 'MCA',
    label: 'Business Revenue — MCA',
    workflow: 'campaign, email, form, signature, payment-ready',
  },
  {
    id: 'BOI',
    label: 'My Florida — BOI',
    workflow: 'campaign, email, form, signature, payment-ready',
  },
  {
    id: 'RENEW',
    label: 'My Florida Postmark — RENEW',
    workflow: 'campaign, email, form, signature, payment-ready',
  },
];

function getCampaignById(id) {
  return CAMPAIGNS.find((campaign) => campaign.id.toLowerCase() === String(id).toLowerCase());
}

module.exports = {
  CAMPAIGNS,
  getCampaignById,
};
