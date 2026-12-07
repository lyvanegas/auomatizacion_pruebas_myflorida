const path = require('node:path');
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
const { defineConfig } = require('@playwright/test');
require('dotenv').config();

const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
const runDirectory = path.resolve('evidence', 'runs', `domain-matrix-${runId}`);

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/domain-form-coverage.spec.js',
  outputDir: path.join(runDirectory, 'artifacts'),
  timeout: 180000,
  expect: {
    timeout: 20000,
  },
  reporter: [
    ['./src/evidence/manifest-reporter.js', { outputFile: path.join(runDirectory, 'manifest.json') }],
    ['list'],
  ],
  use: {
    browserName: 'chromium',
    baseURL: 'https://example.com',
    headless: false,
    ignoreHTTPSErrors: false,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    actionTimeout: 20000,
  },
  workers: 1,
  fullyParallel: false,
  retries: 0,
});
