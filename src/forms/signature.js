function calculateSignatureStrokePath(box, { padding = 35, steps = 8 } = {}) {
  if (!box || typeof box.x !== 'number' || typeof box.width !== 'number') {
    throw new Error('Valid canvas bounding box is required');
  }

  const startX = box.x + padding;
  const endX = box.x + box.width - padding;
  const centerY = box.y + box.height / 2;

  return {
    start: { x: startX, y: centerY },
    end: { x: endX, y: centerY },
    steps,
  };
}

function isSignatureDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return false;
  return /^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl.trim());
}

module.exports = {
  calculateSignatureStrokePath,
  isSignatureDataUrl,
};
