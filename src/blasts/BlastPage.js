class BlastPage {
  constructor(page) {
    this.page = page;
  }

  async openBlastsList(url) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async expectBlastsListVisible() {
    await this.page.getByRole('heading', { name: 'Blasts List' }).waitFor({ state: 'visible', timeout: 20000 });
  }

  async fillCreateBlastForm({
    dataFrom = 'DB',
    dataType = 'NEW',
    dbTable = 'blast_clean',
    sort = 'ASC',
    quantity = '1',
    timeToSend = '0',
    stepPauseMs = 0,
  } = {}) {
    await this.page.locator('select[name="data_from"]').selectOption(dataFrom);
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);

    await this.page.locator('select[name="data_type"]').selectOption(dataType);
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);

    await this.page.locator('select[name="db_table"]').selectOption(dbTable);
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);

    await this.page.locator('select[name="sort"]').selectOption(sort);
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);

    await this.page.locator('input[name="quantity"]').fill(String(quantity));
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);

    await this.page.locator('input[name="time_to_send"]').fill(String(timeToSend));
    if (stepPauseMs > 0) await this.page.waitForTimeout(stepPauseMs);
  }

  async submitCreateBlast() {
    const submitBtn = this.page.getByRole('button', { name: /CREATE BLAST|Create Blast/i });
    await submitBtn.waitFor({ state: 'visible', timeout: 15000 });
    await submitBtn.click();
  }

  getBlastRowByCampaignId(campaignId) {
    return this.page.locator('tbody tr').filter({ hasText: campaignId }).first();
  }

  getBlastRowById(blastId) {
    return this.page.locator('tbody tr').filter({ hasText: blastId }).first();
  }

  async startBlast(blastRow) {
    const startButton = blastRow.getByRole('button', { name: 'Start', exact: true });
    await startButton.waitFor({ state: 'visible', timeout: 15000 });
    await startButton.click();
  }

  async startBlastAndProceed(blastRow) {
    await this.startBlast(blastRow);
    await this.page.waitForTimeout(1000);
  }

  async pauseBlast(blastRow) {
    const pauseButton = blastRow.getByRole('button', { name: 'Pause', exact: true });
    await pauseButton.waitFor({ state: 'visible', timeout: 15000 });
    await pauseButton.click();
  }

  async waitForBlastStatus(blastId, targetStatus = 'FINISHED', { timeoutMs = 120000, pollIntervalMs = 5000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    const observedStatuses = [];

    while (Date.now() < deadline) {
      await this.page.waitForTimeout(1500);
      await this.page.reload({ waitUntil: 'domcontentloaded' });
      await this.expectBlastsListVisible();

      const blastRow = this.getBlastRowById(blastId);
      if (await blastRow.count()) {
        const status = (await blastRow.locator('td').nth(1).innerText()).trim();
        if (observedStatuses[observedStatuses.length - 1] !== status) {
          observedStatuses.push(status);
        }
        if (status === targetStatus) {
          return { success: true, observedStatuses, finalRow: blastRow };
        }
      }

      await this.page.waitForTimeout(pollIntervalMs);
    }

    return { success: false, observedStatuses, finalRow: this.getBlastRowById(blastId) };
  }
}

module.exports = { BlastPage };
