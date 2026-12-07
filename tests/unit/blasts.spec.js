const { test, expect } = require('@playwright/test');
const { validateBlastConfig, normalizeBlastStatus, BLAST_STATUSES } = require('../../src/blasts');

test.describe('Blasts unit tests', () => {
  test('validateBlastConfig rejects missing parameters', () => {
    expect(validateBlastConfig({ dataFrom: '', dataType: 'NEW', dbTable: 'blast_clean', quantity: 1 }).isValid).toBe(false);
    expect(validateBlastConfig({ dataFrom: 'DB', dataType: '', dbTable: 'blast_clean', quantity: 1 }).isValid).toBe(false);
    expect(validateBlastConfig({ dataFrom: 'DB', dataType: 'NEW', dbTable: '', quantity: 1 }).isValid).toBe(false);
  });

  test('validateBlastConfig rejects invalid quantity', () => {
    expect(validateBlastConfig({ dataFrom: 'DB', dataType: 'NEW', dbTable: 'blast_clean', quantity: 0 }).isValid).toBe(false);
    expect(validateBlastConfig({ dataFrom: 'DB', dataType: 'NEW', dbTable: 'blast_clean', quantity: -5 }).isValid).toBe(false);
    expect(validateBlastConfig({ dataFrom: 'DB', dataType: 'NEW', dbTable: 'blast_clean', quantity: 'abc' }).isValid).toBe(false);
  });

  test('validateBlastConfig accepts valid payload', () => {
    const result = validateBlastConfig({ dataFrom: 'DB', dataType: 'NEW', dbTable: 'blast_clean', quantity: '5' });
    expect(result.isValid).toBe(true);
  });

  test('normalizeBlastStatus formats status strings', () => {
    expect(normalizeBlastStatus('  running ')).toBe('RUNNING');
    expect(normalizeBlastStatus(BLAST_STATUSES.FINISHED)).toBe('FINISHED');
  });
});
