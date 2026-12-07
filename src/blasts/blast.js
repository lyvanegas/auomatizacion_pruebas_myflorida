const BLAST_STATUSES = Object.freeze({
  NEW: 'NEW',
  RUNNING: 'RUNNING',
  FINISHED: 'FINISHED',
  PAUSED: 'PAUSED',
});

function validateBlastConfig({ dataFrom, dataType, dbTable, quantity }) {
  if (!dataFrom) {
    return { isValid: false, reason: 'dataFrom is required' };
  }
  if (!dataType) {
    return { isValid: false, reason: 'dataType is required' };
  }
  if (!dbTable) {
    return { isValid: false, reason: 'dbTable is required' };
  }
  const qty = Number(quantity);
  if (isNaN(qty) || qty <= 0) {
    return { isValid: false, reason: 'quantity must be a positive number' };
  }

  return { isValid: true };
}

function normalizeBlastStatus(status) {
  return String(status || '').trim().toUpperCase();
}

module.exports = {
  BLAST_STATUSES,
  validateBlastConfig,
  normalizeBlastStatus,
};
