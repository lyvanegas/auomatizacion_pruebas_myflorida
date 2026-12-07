async function clearPrefilledFormFields(page) {
  const fields = page.locator(
    'input:visible:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="file"]), '
    + 'textarea:visible, select:visible',
  );
  let clearedCount = 0;

  for (let index = 0; index < await fields.count(); index += 1) {
    const field = fields.nth(index);
    const details = await field.evaluate((element) => ({
      tagName: element.tagName.toLowerCase(),
      type: (element.getAttribute('type') || '').toLowerCase(),
      disabled: element.disabled,
      readOnly: Boolean(element.readOnly),
      value: element.value,
      checked: Boolean(element.checked),
      multiple: Boolean(element.multiple),
    }));

    if (details.disabled || details.readOnly) {
      if (details.value || details.checked) {
        throw new Error('A visible prefilled form field cannot be cleared before QA data entry.');
      }
      continue;
    }

    if (details.type === 'checkbox' || details.type === 'radio') {
      if (details.checked) {
        if (details.type === 'radio') {
          await field.evaluate((element) => {
            element.checked = false;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
          });
        } else {
          await field.uncheck({ force: true });
        }
        clearedCount += 1;
      }
    } else if (details.tagName === 'select') {
      if (details.multiple) {
        await field.selectOption([]);
      } else {
        await field.evaluate((element) => {
          element.selectedIndex = -1;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
      clearedCount += 1;
    } else if (details.value && !['color', 'range'].includes(details.type)) {
      await field.fill('');
      clearedCount += 1;
    }
  }

  console.log(`Cleared ${clearedCount} visible prefilled form control(s) before QA data entry.`);
}

async function previewAndClearPrefilledForm(page) {
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS ?? 5000);
  if (!Number.isFinite(pauseMs) || pauseMs < 0) {
    throw new Error('FORM_VISUAL_PAUSE_MS must be a non-negative number.');
  }
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
  await clearPrefilledFormFields(page);
}

async function previewPrefilledForm(page) {
  const pauseMs = Number(process.env.FORM_VISUAL_PAUSE_MS ?? 5000);
  if (!Number.isFinite(pauseMs) || pauseMs < 0) {
    throw new Error('FORM_VISUAL_PAUSE_MS must be a non-negative number.');
  }
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

async function fillFieldIfEmpty(field, value) {
  const details = await field.evaluate((element) => ({
    tagName: element.tagName.toLowerCase(),
    value: element.value,
  }));
  if (String(details.value || '').trim()) {
    return false;
  }

  if (details.tagName === 'select') {
    await field.selectOption(String(value));
  } else {
    await field.fill(String(value));
  }
  return true;
}

module.exports = {
  clearPrefilledFormFields,
  fillFieldIfEmpty,
  previewAndClearPrefilledForm,
  previewPrefilledForm,
};
