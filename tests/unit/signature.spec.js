const { test, expect } = require('@playwright/test');
const { calculateSignatureStrokePath, isSignatureDataUrl } = require('../../src/forms');
const { SignaturePage } = require('../../src/forms/SignaturePage');

test.describe('Signature validation unit tests', () => {
  test('calculateSignatureStrokePath generates correct mouse coordinates', () => {
    const box = { x: 100, y: 200, width: 400, height: 150 };
    const path = calculateSignatureStrokePath(box, { padding: 35, steps: 8 });

    expect(path.start).toEqual({ x: 135, y: 275 });
    expect(path.end).toEqual({ x: 465, y: 275 });
    expect(path.steps).toBe(8);
  });

  test('calculateSignatureStrokePath throws error for invalid bounding box', () => {
    expect(() => calculateSignatureStrokePath(null)).toThrow('Valid canvas bounding box is required');
  });

  test('isSignatureDataUrl validates base64 image data URLs', () => {
    expect(isSignatureDataUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')).toBe(true);
    expect(isSignatureDataUrl('data:image/jpeg;base64,123456789')).toBe(true);
    expect(isSignatureDataUrl('https://example.com/signature.png')).toBe(false);
    expect(isSignatureDataUrl('')).toBe(false);
  });

  test('drawSignature changes the designated signature canvas before it can be saved', async ({ page }) => {
    await page.setContent(`
      <canvas id="signCanvas" width="400" height="150" style="width: 400px; height: 150px"></canvas>
      <button>Save</button>
      <script>
        const canvas = document.querySelector('#signCanvas');
        const context = canvas.getContext('2d');
        let drawing = false;
        canvas.addEventListener('mousedown', (event) => {
          drawing = true;
          context.beginPath();
          context.moveTo(event.offsetX, event.offsetY);
        });
        canvas.addEventListener('mousemove', (event) => {
          if (!drawing) return;
          context.lineWidth = 3;
          context.strokeStyle = '#000';
          context.lineTo(event.offsetX, event.offsetY);
          context.stroke();
        });
        canvas.addEventListener('mouseup', () => { drawing = false; });
      </script>
    `);
    const canvas = page.locator('#signCanvas');
    const originalImage = await canvas.evaluate((element) => element.toDataURL());
    const signaturePage = new SignaturePage(page);

    await signaturePage.drawSignature();

    await expect(canvas).toBeVisible();
    expect(await canvas.evaluate((element) => element.toDataURL())).not.toBe(originalImage);
  });
});
