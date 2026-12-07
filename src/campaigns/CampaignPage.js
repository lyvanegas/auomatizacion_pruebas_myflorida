class CampaignPage {
  constructor(page) {
    this.page = page;
  }

  async openCampaignList(url) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async expectCampaignListVisible() {
    await this.page.locator('body').waitFor({ state: 'visible', timeout: 15000 });
  }

  async waitForCampaignTable() {
    await this.page.locator('table').first().waitFor({ state: 'visible', timeout: 20000 });
  }

  async filterByStatus(status) {
    const select = this.page.getByLabel('Status');
    await select.waitFor({ state: 'visible', timeout: 15000 });
    await select.selectOption(status);
  }

  async filterByType(type) {
    const select = this.page.getByLabel('Type');
    await select.waitFor({ state: 'visible', timeout: 15000 });
    await select.selectOption(type);
  }

  async filterByState(state) {
    const select = this.page.getByLabel('State');
    await select.waitFor({ state: 'visible', timeout: 15000 });
    await select.selectOption(state);
  }

  async filterCampaigns({ status, type, state } = {}) {
    if (status) await this.filterByStatus(status);
    if (type) await this.filterByType(type);
    if (state) await this.filterByState(state);
  }

  getCampaignRow({ status, type, state, name } = {}) {
    let locator = this.page.locator('tr.campaign-row:not(.is-filtered-out), table tbody tr');

    if (status) {
      locator = locator.filter({ has: this.page.locator(`[data-status="${status}"]`) }).or(
        this.page.locator(`tr.campaign-row[data-status="${status}"]`)
      );
    }
    if (type) {
      locator = locator.filter({ has: this.page.locator(`[data-type="${type}"]`) }).or(
        this.page.locator(`tr.campaign-row[data-type="${type}"]`)
      );
    }
    if (name) {
      locator = locator.filter({ hasText: name });
    }

    return locator.first();
  }

  async clickCampaignByName(campaignName) {
    const button = this.page.getByRole('link', { name: new RegExp(campaignName, 'i') }).first();
    await button.waitFor({ state: 'visible', timeout: 15000 });
    await button.click();
  }

  async clickCreateBlastForCampaign(campaignName) {
    const row = this.page.locator('tr').filter({ hasText: campaignName }).first();
    const createBlastLink = row.locator('a[href*="blast_create.php"]').first();
    await createBlastLink.waitFor({ state: 'visible', timeout: 15000 });
    await createBlastLink.click();
  }
}

module.exports = { CampaignPage };

