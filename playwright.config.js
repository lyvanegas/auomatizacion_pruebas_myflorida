const { defineConfig } = require('@playwright/test');
const path = require('node:path');
require('dotenv').config();

const manualPaymentEntry = process.env.MANUAL_PAYMENT_ENTRY === 'true';
if (manualPaymentEntry) {
  process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
}

const evidenceRunId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
const evidenceRunDirectory = path.resolve('evidence', 'runs', evidenceRunId);

module.exports = defineConfig({
  testDir: './tests',
  testMatch: ['**/*.spec.js', '**/*.test.js'],
  outputDir: path.join(evidenceRunDirectory, 'artifacts'),
  timeout: Number(process.env.TEST_TIMEOUT || 120000),
  expect: {
    timeout: 10000,
  },
  reporter: [
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['./src/evidence/manifest-reporter.js', { outputFile: path.join(evidenceRunDirectory, 'manifest.json') }],
    ['list'],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'https://example.com',
    slowMo: 1000,
    ignoreHTTPSErrors: true,
    trace: manualPaymentEntry ? 'off' : 'retain-on-failure',
    screenshot: manualPaymentEntry ? 'off' : 'only-on-failure',
    video: manualPaymentEntry ? 'off' : 'retain-on-failure',
  },
  retries: Number(process.env.TEST_RETRIES || 0),
  fullyParallel: false,
});
