const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const EvidenceManifestReporter = require('../../src/evidence/manifest-reporter');
const {
  buildReportSummary,
  buildTestRecord,
  renderSummaryMarkdown,
  sanitizeErrorMessage,
} = EvidenceManifestReporter;

test.describe('Evidence manifest', () => {
  test('records test details and only keeps attachment paths within the run directory', () => {
    const runDirectory = path.resolve('evidence/runs/test-run');
    const record = buildTestRecord({
      id: 'test-id',
      titlePath: () => ['smoke', 'opens a page'],
      location: { file: path.resolve('tests/smoke/smoke.spec.js'), line: 3 },
      expectedStatus: 'passed',
      annotations: [{ type: 'test_id', description: 'TC-SMOKE-001' }],
      parent: { project: () => ({ name: 'chromium' }) },
    }, {
      status: 'passed',
      retry: 0,
      duration: 125,
      errors: [],
      attachments: [
        {
          name: 'screenshot',
          contentType: 'image/png',
          path: path.join(runDirectory, 'artifacts', 'page.png'),
        },
        {
          name: 'external',
          contentType: 'text/plain',
          path: path.resolve('outside.txt'),
        },
      ],
    }, runDirectory);

    expect(record).toMatchObject({
      id: 'test-id',
      title: 'smoke › opens a page',
      file: 'tests/smoke/smoke.spec.js',
      line: 3,
      project: 'chromium',
      status: 'passed',
      durationMs: 125,
      attachments: [
        { name: 'screenshot', path: 'artifacts/page.png' },
        { name: 'external', path: null },
      ],
    });
  });

  test('redacts secrets, card numbers, and URL query parameters from error messages', () => {
    const sanitized = sanitizeErrorMessage(
      'password=pass123 token:abc123 card 4111 1111 1111 1111 at https://qa.example.test/form?token=private',
    );

    expect(sanitized).not.toContain('pass123');
    expect(sanitized).not.toContain('abc123');
    expect(sanitized).not.toContain('4111 1111 1111 1111');
    expect(sanitized).not.toContain('?token=private');
    expect(sanitized).toContain('https://qa.example.test/form');
  });

  test('writes the manifest beside the actual Playwright run artifacts', () => {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'myflorida-evidence-'));
    const runDirectory = path.join(temporaryDirectory, 'actual-run');
    const configuredRunDirectory = path.join(temporaryDirectory, 'configured-run');
    const outputDir = path.join(runDirectory, 'artifacts');
    const screenshotPath = path.join(outputDir, 'failure.png');
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(screenshotPath, 'local screenshot placeholder');

    try {
      const reporter = new EvidenceManifestReporter({
        outputFile: path.join(configuredRunDirectory, 'manifest.json'),
      });
      reporter.onBegin({
        outputDir: path.join(configuredRunDirectory, 'artifacts'),
        projects: [{ use: { baseURL: 'data:text/html,local' } }],
      });
      reporter.onTestEnd({
        id: 'failure-id',
        titlePath: () => ['local failure'],
        expectedStatus: 'passed',
        annotations: [],
        parent: { project: () => ({ name: 'chromium' }) },
      }, {
        status: 'failed',
        retry: 0,
        duration: 100,
        errors: [{ message: 'expected failure' }],
        attachments: [{
          name: 'screenshot',
          contentType: 'image/png',
          path: screenshotPath,
        }],
      });
      reporter.onEnd({ status: 'failed' });

      const manifestPath = path.join(runDirectory, 'manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const summaryPath = path.join(runDirectory, 'summary.md');
      expect(manifest.summary.failed).toBe(1);
      expect(manifest.tests[0].attachments).toEqual([
        { name: 'screenshot', contentType: 'image/png', path: 'artifacts/failure.png' },
      ]);
      expect(fs.readFileSync(summaryPath, 'utf8')).toContain('1 total; 0 passed; 1 failed');
    } finally {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  test('counts unique final results and records retries and flaky tests accurately', () => {
    const attempts = [
      { id: 'retrying-test', file: 'tests/forms/form.spec.js', title: 'form test', status: 'failed', retry: 0, errors: [], attachments: [] },
      { id: 'retrying-test', file: 'tests/forms/form.spec.js', title: 'form test', status: 'passed', retry: 1, errors: [], attachments: [] },
      { id: 'skipped-test', file: 'tests/domains/domains.spec.js', title: 'domain test', status: 'skipped', retry: 0, errors: [], attachments: [] },
      { id: 'timeout-test', file: 'tests/forms/timeout.spec.js', title: 'timeout test', status: 'timedOut', retry: 0, errors: ['timeout'], attachments: [] },
      { id: 'interrupted-test', file: 'tests/smoke/interrupted.spec.js', title: 'interrupted test', status: 'interrupted', retry: 0, errors: [], attachments: [] },
    ];

    const summary = buildReportSummary(attempts);

    expect(summary).toMatchObject({
      total: 4,
      attempts: 5,
      passed: 1,
      failed: 0,
      skipped: 1,
      timedOut: 1,
      interrupted: 1,
      other: 0,
      retryAttempts: 1,
      retried: 1,
      flaky: 1,
      areas: {
        forms: { total: 2, passed: 1, timedOut: 1 },
        domains: { total: 1, skipped: 1 },
        smoke: { total: 1, interrupted: 1 },
      },
    });
    expect(summary.tests.find(({ id }) => id === 'retrying-test')).toMatchObject({
      status: 'passed',
      retryCount: 1,
      flaky: true,
    });
  });

  test('renders failure information and relative evidence links in the summary', () => {
    const summary = buildReportSummary([{
      id: 'failed-test',
      file: 'tests/forms/form.spec.js',
      title: 'form test',
      status: 'failed',
      retry: 0,
      durationMs: 125,
      errors: ['Error: token=private-value failed'],
      attachments: [{ name: 'trace', contentType: 'application/zip', path: 'artifacts/failure/trace.zip' }],
    }]);
    const markdown = renderSummaryMarkdown({
      runId: 'local-run',
      environment: 'local',
      baseOrigin: null,
      startedAt: '2026-10-16T00:00:00.000Z',
      finishedAt: '2026-10-16T00:00:01.000Z',
      status: 'failed',
      summary,
    });

    expect(markdown).toContain('1 total; 0 passed; 1 failed');
    expect(markdown).toContain('Results by area');
    expect(markdown).toContain('[trace](<artifacts/failure/trace.zip>)');
    expect(markdown).toContain('Error: token=[REDACTED]');
    expect(markdown).not.toContain('private-value');
  });
});
