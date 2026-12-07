const { defineConfig } = require('@playwright/test');
const baseConfig = require('./playwright.config');
const { STORAGE_STATE_PATH } = require('./src/auth/session');

module.exports = defineConfig({
  ...baseConfig,
  workers: 1,
  fullyParallel: false,
  projects: [
    {
      name: 'qa-auth-setup',
      testMatch: '**/qa-session.setup.js',
    },
    ...[
      ['mca', '**/e2e/mca-complete.spec.js'],
      ['boi', '**/e2e/boi-complete.spec.js'],
      ['renew', '**/e2e/renew-complete.spec.js'],
    ].map(([name, testMatch]) => ({
      name,
      dependencies: ['qa-auth-setup'],
      testMatch,
      use: {
        ...baseConfig.use,
        storageState: STORAGE_STATE_PATH,
      },
    })),
  ],
});
