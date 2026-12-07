const fs = require('node:fs');
const { defineConfig } = require('@playwright/test');
const baseConfig = require('./playwright.config');
const { STORAGE_STATE_PATH } = require('./src/auth/session');

if (!fs.existsSync(STORAGE_STATE_PATH)) {
  throw new Error(`Saved QA login session not found at ${STORAGE_STATE_PATH}. Run test:login:success:visual first.`);
}

module.exports = defineConfig({
  ...baseConfig,
  use: {
    ...baseConfig.use,
    storageState: STORAGE_STATE_PATH,
  },
});
