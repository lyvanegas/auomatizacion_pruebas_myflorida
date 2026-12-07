const { test, expect } = require('@playwright/test');
const { buildLoginPayload, validateCredentials } = require('../../src/auth');

test.describe('Authentication unit tests', () => {
  test('validateCredentials rejects missing username', () => {
    const result = validateCredentials({ username: '', password: 'secret123' });
    expect(result.isValid).toBe(false);
    expect(result.reason).toBe('username is required');
  });

  test('validateCredentials rejects missing password', () => {
    const result = validateCredentials({ username: 'user@test.com', password: '' });
    expect(result.isValid).toBe(false);
    expect(result.reason).toBe('password is required');
  });

  test('buildLoginPayload creates a valid payload', () => {
    const payload = buildLoginPayload({ username: '  user@test.com  ', password: 'secret123', rememberMe: true });

    expect(payload.username).toBe('user@test.com');
    expect(payload.password).toBe('secret123');
    expect(payload.rememberMe).toBe(true);
    expect(payload.submittedAt).toBeTruthy();
  });
});
