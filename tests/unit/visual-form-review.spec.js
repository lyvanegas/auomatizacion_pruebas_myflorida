const { test, expect } = require('@playwright/test');
const {
  clearPrefilledFormFields,
  fillFieldIfEmpty,
  previewPrefilledForm,
} = require('../../src/forms/visual-form-review');

test('clears visible prefilled form controls without touching hidden fields', async ({ page }) => {
  await page.setContent(`
    <input id="company" value="Prefilled Company">
    <input id="phone" value="3055550100">
    <textarea id="notes">Prefilled notes</textarea>
    <input id="terms" type="checkbox" checked>
    <input id="contact" type="radio" checked>
    <select id="state"><option value="FL" selected>Florida</option><option value="NY">New York</option></select>
    <input id="token" type="hidden" value="keep-this-hidden-value">
  `);

  await clearPrefilledFormFields(page);

  await expect(page.locator('#company')).toHaveValue('');
  await expect(page.locator('#phone')).toHaveValue('');
  await expect(page.locator('#notes')).toHaveValue('');
  await expect(page.locator('#terms')).not.toBeChecked();
  await expect(page.locator('#contact')).not.toBeChecked();
  await expect(page.locator('#state')).toHaveValue('');
  await expect(page.locator('#token')).toHaveValue('keep-this-hidden-value');
});

test('fills only blank MCA fields and preserves prefilled values', async ({ page }) => {
  await page.setContent(`
    <input id="company" value="Prefilled Company">
    <input id="phone" value="3055550100">
    <input id="email" value="">
    <select id="state"><option value="">Select state</option><option value="FL">Florida</option></select>
    <input id="owner" value="Existing Owner">
    <input id="hidden" type="hidden" value="keep-this-hidden-value">
  `);

  const company = page.locator('#company');
  await company.fill('QA MCA Demo LLC');
  await fillFieldIfEmpty(page.locator('#phone'), '2025550100');
  await fillFieldIfEmpty(page.locator('#email'), 'mca-qa@example.invalid');
  await fillFieldIfEmpty(page.locator('#state'), 'FL');
  await fillFieldIfEmpty(page.locator('#owner'), 'QA Test Owner');

  await expect(company).toHaveValue('QA MCA Demo LLC');
  await expect(page.locator('#phone')).toHaveValue('3055550100');
  await expect(page.locator('#email')).toHaveValue('mca-qa@example.invalid');
  await expect(page.locator('#state')).toHaveValue('FL');
  await expect(page.locator('#owner')).toHaveValue('Existing Owner');
  await expect(page.locator('#hidden')).toHaveValue('keep-this-hidden-value');
});

test('previews prefilled form without clearing its values', async ({ page }) => {
  await page.setContent('<input id="company" value="Prefilled Company">');
  const previousPause = process.env.FORM_VISUAL_PAUSE_MS;
  process.env.FORM_VISUAL_PAUSE_MS = '0';

  try {
    await previewPrefilledForm(page);
    await expect(page.locator('#company')).toHaveValue('Prefilled Company');
  } finally {
    if (previousPause === undefined) {
      delete process.env.FORM_VISUAL_PAUSE_MS;
    } else {
      process.env.FORM_VISUAL_PAUSE_MS = previousPause;
    }
  }
});
