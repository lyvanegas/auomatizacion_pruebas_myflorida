const DEFAULT_LOGIN_TIMEOUT = 30000;

function validateCredentials({ username, password }) {
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  const normalizedPassword = typeof password === 'string' ? password.trim() : '';

  if (!normalizedUsername) {
    return { isValid: false, reason: 'username is required' };
  }

  if (!normalizedPassword) {
    return { isValid: false, reason: 'password is required' };
  }

  return { isValid: true, username: normalizedUsername };
}

function buildLoginPayload({ username, password, rememberMe = false } = {}) {
  const validation = validateCredentials({ username, password });

  if (!validation.isValid) {
    throw new Error(validation.reason);
  }

  return {
    username: validation.username,
    password: String(password).trim(),
    rememberMe: Boolean(rememberMe),
    submittedAt: new Date().toISOString(),
  };
}

module.exports = {
  DEFAULT_LOGIN_TIMEOUT,
  validateCredentials,
  buildLoginPayload,
};
