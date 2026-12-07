const { test, expect } = require('@playwright/test');
const { validateBasicInfo, validateOwnerInfo, normalizePhoneNumber } = require('../../src/forms');

test.describe('Forms unit tests', () => {
  test('normalizePhoneNumber removes non-digits', () => {
    expect(normalizePhoneNumber('(305) 555-0100')).toBe('3055550100');
    expect(normalizePhoneNumber('+1-305-555-0100')).toBe('13055550100');
  });

  test('validateBasicInfo rejects missing or invalid fields', () => {
    expect(validateBasicInfo({ companyName: '', companyPhone: '3055550100', acceptTerms: true }).isValid).toBe(false);
    expect(validateBasicInfo({ companyName: 'Acme Corp', companyPhone: '123', acceptTerms: true }).isValid).toBe(false);
    expect(validateBasicInfo({ companyName: 'Acme Corp', companyPhone: '3055550100', acceptTerms: false }).isValid).toBe(false);
  });

  test('validateBasicInfo accepts valid payload', () => {
    const result = validateBasicInfo({ companyName: 'Acme Corp', companyPhone: '(305) 555-0100', acceptTerms: true });
    expect(result.isValid).toBe(true);
    expect(result.companyName).toBe('Acme Corp');
    expect(result.companyPhone).toBe('3055550100');
  });

  test('validateOwnerInfo rejects invalid percentage or missing name', () => {
    expect(validateOwnerInfo({ ownerName: '', ownerPhone: '3055550100', ownerPercentage: 100 }).isValid).toBe(false);
    expect(validateOwnerInfo({ ownerName: 'John Doe', ownerPhone: '3055550100', ownerPercentage: 150 }).isValid).toBe(false);
    expect(validateOwnerInfo({ ownerName: 'John Doe', ownerPhone: '3055550100', ownerPercentage: 0 }).isValid).toBe(false);
  });

  test('validateOwnerInfo accepts valid owner data', () => {
    const result = validateOwnerInfo({ ownerName: 'Jane Doe', ownerPhone: '3055550100', ownerPercentage: '100' });
    expect(result.isValid).toBe(true);
    expect(result.ownerName).toBe('Jane Doe');
    expect(result.ownerPhone).toBe('3055550100');
    expect(result.ownerPercentage).toBe(100);
  });
});
