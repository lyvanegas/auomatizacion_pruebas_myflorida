class FormPage {
  constructor(page) {
    this.page = page;
  }

  async openForm(url) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async expectHeading(titlePattern) {
    const heading = this.page.getByRole('heading', { name: titlePattern });
    await heading.waitFor({ state: 'visible', timeout: 20000 });
    return heading;
  }

  async expectBasicInformationVisible() {
    await this.expectHeading(/Basic Information/i);
  }

  async fillBasicInformation({ companyName, feiEin, companyPhone, acceptTerms = true } = {}) {
    if (companyName) {
      const companyNameField = this.page.locator('[name="company_name"]');
      if (await companyNameField.count()) {
        await companyNameField.fill(companyName);
      } else {
        await this.page.getByLabel(/Company Legal Name/i).fill(companyName);
      }
    }
    if (feiEin) {
      const feiEinField = this.page.locator('input[placeholder="Enter FEI/EIN Number"]');
      const feiEinFieldCount = await feiEinField.count();
      if (feiEinFieldCount !== 1) {
        throw new Error(`Expected exactly one FEI/EIN field, found ${feiEinFieldCount}`);
      }
      await feiEinField.fill(feiEin);
    }
    if (companyPhone) {
      const companyPhoneField = this.page.locator('[name="company_phone"]');
      if (await companyPhoneField.count()) {
        await companyPhoneField.fill(companyPhone);
      } else {
        await this.page.getByLabel(/Company Phone/i).fill(companyPhone);
      }
    }
    if (acceptTerms) {
      const termsCheckbox = this.page
        .getByText(/I agree to the Terms & Conditions/i)
        .or(this.page.locator('input[name*="agree"], input[type="checkbox"]'));
      await termsCheckbox.first().click();
    }
  }

  async clickNextStep() {
    const nextBtn = this.page.getByRole('button', { name: /Next Step|Next|Continue|Continuar/i });
    await nextBtn.waitFor({ state: 'visible', timeout: 15000 });
    await nextBtn.click();
  }

  async expectOwnerInformationVisible() {
    await this.expectHeading(/Owner Information/i);
  }

  async fillOwnerInformation({ ownerName, ownerPhone, ownerPercentage = '100' } = {}) {
    if (ownerName) {
      await this.page.locator('[name="owner_name"]').fill(ownerName);
    }
    if (ownerPhone) {
      await this.page.locator('[name="owner_phone"]').fill(ownerPhone);
    }
    if (ownerPercentage) {
      await this.page.locator('[name="owner_percentage"]').fill(String(ownerPercentage));
    }
  }

  async clickContinueToPayment() {
    const paymentBtn = this.page.getByRole('button', { name: /Continue to Payment|Payment|Pagar/i });
    await paymentBtn.waitFor({ state: 'visible', timeout: 15000 });
    await paymentBtn.click();
  }
}

module.exports = { FormPage };
