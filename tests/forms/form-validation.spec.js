const { test, expect } = require('@playwright/test');
const { FormPage } = require('../../src/forms/FormPage');

test.describe('Forms flow', () => {
  test('TC-FORM-001: FormPage fills Basic and Owner Information steps', async ({ page }) => {
    test.skip(!process.env.FORM_TEST_URL, 'FORM_TEST_URL is required to run real form tests');

    const formPage = new FormPage(page);
    await formPage.openForm(process.env.FORM_TEST_URL);
    await formPage.expectBasicInformationVisible();

    await formPage.fillBasicInformation({
      companyName: process.env.FORM_TEST_COMPANY_NAME || 'test --QA Test Company',
      companyPhone: process.env.FORM_TEST_PHONE || '3055550100',
      acceptTerms: true,
    });
    await formPage.clickNextStep();

    await formPage.expectOwnerInformationVisible();
    await formPage.fillOwnerInformation({
      ownerName: process.env.FORM_TEST_OWNER_NAME || 'QA Owner',
      ownerPhone: process.env.FORM_TEST_PHONE || '3055550100',
      ownerPercentage: '100',
    });
  });
});
