const dotenv = require('dotenv');

dotenv.config();

function getRequiredEnv(name) {
  const value = process.env[name];

  if (!value || !String(value).trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function isProduction() {
  return (process.env.TEST_ENV || '').toLowerCase() === 'production';
}

module.exports = {
  getRequiredEnv,
  isProduction,
};
