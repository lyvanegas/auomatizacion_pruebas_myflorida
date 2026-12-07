async function openCampaigns(page, { baseUrl, loginUrl, useSavedSession = false } = {}) {
  if (useSavedSession) {
    const campaignsUrl = `${String(baseUrl).replace(/\/+$/, '')}/campaigns.php`;
    await page.goto(campaignsUrl, { waitUntil: 'domcontentloaded' });
  } else {
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
    await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
    await page.getByRole('button', { name: 'Login' }).click();
    await page.getByRole('link', { name: 'Campaigns', exact: true }).click();
  }

  await page.waitForURL(/campaigns\.php/i, { timeout: 20000 });
}

module.exports = { openCampaigns };
