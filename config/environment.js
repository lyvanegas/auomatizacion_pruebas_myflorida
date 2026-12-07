const dotenv = require('dotenv');

dotenv.config();

const VALID_ENVIRONMENTS = ['local', 'development', 'staging', 'production'];

function normalizeEnvironment(value) {
  const normalized = (value || 'local').trim().toLowerCase();
  return VALID_ENVIRONMENTS.includes(normalized) ? normalized : 'local';
}

function getEnvironmentConfig() {
  return {
    env: normalizeEnvironment(process.env.TEST_ENV),
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    headless: process.env.HEADLESS !== 'false',
    timeout: Number(process.env.TEST_TIMEOUT || 30000),
    retries: Number(process.env.TEST_RETRIES || 1),
  };
}

module.exports = {
  VALID_ENVIRONMENTS,
  normalizeEnvironment,
  getEnvironmentConfig,
};
