const { test, expect } = require('@playwright/test');

/**
 * BOI – Flujo completo visual (headed) hasta la pasarela de pago.
 * Si ocurre cualquier error, Playwright captura automáticamente una captura
 * de pantalla (configurada en playwright.config.js con `screenshot: 'only-on-failure'`).
 * Además, usamos `test.info().attach` para añadir el mensaje de error al informe.
 */

test.describe('BOI – Flujo completo visualizado', () => {
  // Pre‑condiciones: URL y credenciales obligatorias
  test.beforeEach(async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'BASE_URL no está configurado');
    test.skip(!process.env.QA_USERNAME || !process.env.QA_PASSWORD, 'Credenciales QA faltantes');
    const baseUrl = process.env.BASE_URL.replace(/\/+$/, '');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('username').fill(process.env.QA_USERNAME);
    await page.getByPlaceholder('********').fill(process.env.QA_PASSWORD);
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page).not.toHaveURL(/login\\.php$/i, { timeout: 20000 });
  });

  test('TC-BOI-001: flujo completo hasta PAYMENT_READY_FOR_MANUAL_VALIDATION', async ({ page }) => {
    try {
      const baseUrl = process.env.BASE_URL.replace(/\\/+$/, '');

      // 1️⃣ Ir a la lista de campañas y seleccionar BOI
      await page.goto(`${baseUrl}/campaigns`, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\\/campaigns/i, { timeout: 10000 });
      console.log('✅ Página de campañas cargada');
      // Aplicar filtro Status = TEST
      const statusSelect = page.getByLabel(/Status/i);
      await statusSelect.selectOption('TEST');
      console.log('✅ Filtro Status TEST aplicado');
      const boiRow = page.getByRole('row', { name: /BOI/i });
      await expect(boiRow).toBeVisible({ timeout: 10000 });
      await boiRow.getByRole('button', { name: /Select/i }).click();
      await page.waitForTimeout(2000);

      // 2️⃣ Crear un Blast (draft) – sin envío real
      await page.getByRole('button', { name: /Create Blast/i }).click();
      await page.getByPlaceholder('Blast name').fill('BOI Demo Blast');
      await page.getByPlaceholder('Subject').fill('Build Business Credit');
      await page.getByPlaceholder('From email').fill('info@revbizus.com');
      // Campos solicitados
      await page.getByPlaceholder('Quantity').fill('1');
      await page.getByPlaceholder('Time To Send (sec)').fill('0');
      console.log('✅ Campos Quantity y Time To Send configurados');
      await page.getByRole('button', { name: /Save Draft/i }).click();
      await expect(page.getByText('Draft saved')).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(2000);

      // 3️⃣ Navegar a blasts.php y crear el blast
await page.getByRole('button', { name: /Create Blast/i }).click();
await page.waitForURL(/blasts\.php/i, { timeout: 15000 });
console.log('✅ Navegado a blasts.php');

// 4️⃣ Encontrar el último blast creado y pulsar Start
const startButtons = page.locator('button.btn-success:has-text("Start")');
const lastStart = startButtons.last();
await lastStart.click();
console.log('✅ Botón Start del último blast pulsado');

// 5️⃣ Confirmar inicio del blast
await page.getByRole('button', { name: /Accept/i }).click();
console.log('✅ Confirmación de inicio aceptada');

// 6️⃣ Simular apertura del formulario desde el email (botón en UI)
await page.getByRole('button', { name: /Open Form/i }).click();
await page.waitForTimeout(2000);

      // 4️⃣ Completar formulario básico
      await page.getByPlaceholder('First name').fill('Juan');
      await page.getByPlaceholder('Last name').fill('Pérez');
      await page.getByPlaceholder('Email').fill('juan.perez@example.com');
      await page.getByPlaceholder('Phone').fill('555-1234');
      await page.getByRole('button', { name: /Continue|Next/i }).click();
      await page.waitForTimeout(2000);

      // 5️⃣ Llegar a la pasarela de pago y validar el stop
      const paymentStop = page.locator('text=PAYMENT_READY_FOR_MANUAL_VALIDATION');
      await expect(paymentStop).toBeVisible({ timeout: 20000 });

      // Captura final de evidencia
      await page.screenshot({ path: 'evidence/boi-full-flow-final.png', fullPage: true });
    } catch (err) {
      test.info().attach('error', { body: err.message, contentType: 'text/plain' });
      throw err;
    }
  });
});
