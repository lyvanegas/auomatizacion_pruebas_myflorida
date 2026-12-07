class SignaturePage {
  constructor(page) {
    this.page = page;
  }

  async getSignatureCanvas() {
    const namedCanvas = this.page.locator('#signCanvas');
    return (await namedCanvas.count()) ? namedCanvas : this.page.locator('canvas:visible').last();
  }

  async expectSignatureCanvasVisible() {
    const canvas = await this.getSignatureCanvas();
    await canvas.waitFor({ state: 'visible', timeout: 20000 });
    return canvas;
  }

  async drawSignature({ padding = 35, steps = 8 } = {}) {
    const canvas = await this.expectSignatureCanvasVisible();
    const box = await canvas.boundingBox();
    if (!box || box.width <= padding * 2 || box.height <= 0) {
      throw new Error('Signature canvas bounding box is not available');
    }

    const originalImage = await canvas.evaluate((element) => element.toDataURL());
    const path = [
      { x: box.x + padding, y: box.y + box.height * 0.65 },
      { x: box.x + box.width * 0.28, y: box.y + box.height * 0.3 },
      { x: box.x + box.width * 0.43, y: box.y + box.height * 0.68 },
      { x: box.x + box.width * 0.62, y: box.y + box.height * 0.32 },
      { x: box.x + box.width - padding, y: box.y + box.height * 0.62 },
    ];

    await this.page.mouse.move(path[0].x, path[0].y);
    await this.page.mouse.down();
    for (const point of path.slice(1)) {
      await this.page.mouse.move(point.x, point.y, { steps });
    }
    await this.page.mouse.up();

    const drawnImage = await canvas.evaluate((element) => element.toDataURL());
    if (drawnImage === originalImage) {
      throw new Error('Signature was not drawn on the canvas; refusing to save an empty signature.');
    }
  }

  async saveSignature() {
    const saveBtn = this.page.getByRole('button', { name: 'Save', exact: true });
    await saveBtn.waitFor({ state: 'visible', timeout: 15000 });
    await saveBtn.click();
  }

  async clearSignature() {
    const clearBtn = this.page.getByRole('button', { name: /Clear|Limpiar|Reset/i });
    await clearBtn.waitFor({ state: 'visible', timeout: 15000 });
    await clearBtn.click();
  }
}

module.exports = { SignaturePage };
