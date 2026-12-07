const { test, expect } = require('@playwright/test');
const {
  buildDashboardData,
  buildTrends,
  sanitizeFailure,
  summarizeWeekly,
} = require('../../src/reporting/dashboard-data');
const { getDateKey } = require('../../src/blasts/today-blasts');

function matrixManifest(runId, startedAt, tests) {
  return {
    runId,
    startedAt,
    status: 'failed',
    tests,
  };
}

function matrixTest(domain, formType, status, errors = []) {
  return {
    file: 'tests/domains/domain-form-coverage.spec.js',
    title: `domains/domain-form-coverage.spec.js › BOI and RENEW domain form coverage › ${formType} form reaches payment gate on ${domain}`,
    status,
    durationMs: 1234,
    annotations: [{ type: 'domain', description: domain }],
    errors,
  };
}

function weeklyManifest(runId, startedAt, tests) {
  return { runId, startedAt, status: 'failed', tests };
}

function weeklyTest(domain, status, errors = []) {
  return {
    file: 'tests/domains/domains-weekly.spec.js',
    title: `domains/domains-weekly.spec.js › weekly browser check: ${domain}`,
    status,
    durationMs: 2000,
    errors,
  };
}

test.describe('Dashboard matrix data', () => {
  test('normalizes displayed blast dates for weekly grouping', () => {
    expect(getDateKey('03/11/2026 10:52')).toBe('2026-11-03');
    expect(getDateKey('2026-11-03 10:52')).toBe('2026-11-03');
    expect(getDateKey('not a date')).toBeNull();
  });

  test('selects the latest domain matrix and counts BOI and RENEW independently', () => {
    const today = new Date();
    const todayStartedAt = new Date(today.setHours(8, 0, 0, 0)).toISOString();
    const yesterdayStartedAt = new Date(Date.now() - 86_400_000).toISOString();
    const data = buildDashboardData([
      matrixManifest('domain-matrix-old', yesterdayStartedAt, [
        matrixTest('older.example.com', 'BOI', 'passed'),
      ]),
      matrixManifest('domain-matrix-new', todayStartedAt, [
        matrixTest('example.com', 'BOI', 'failed', ['Error: token=private-value']),
        matrixTest('example.com', 'RENEW', 'passed'),
      ]),
      matrixManifest('domain-matrix-not-a-matrix', '2026-10-22T08:00:00.000Z', [
        { file: 'tests/unit/smoke.spec.js', title: 'local smoke', status: 'passed' },
      ]),
      matrixManifest('unrelated-run', '2026-10-21T08:00:00.000Z', [
        matrixTest('ignored.example.com', 'BOI', 'passed'),
      ]),
    ]);

    expect(data.latestMatrix.runId).toBe('domain-matrix-accumulated');
    expect(data.matrixHistory).toHaveLength(2);
    expect(data.latestMatrix.summary).toMatchObject({
      total: 2,
      passed: 1,
      failed: 1,
      boi: { total: 1, failed: 1 },
      renew: { total: 1, passed: 1 },
    });
    expect(data.latestMatrix.cases[0].failure).not.toContain('private-value');
  });

  test('keeps failure details sanitized and bounds the display length', () => {
    const failure = sanitizeFailure('token=secret-value https://example.test/form?token=secret-value 4111 1111 1111 1111');

    expect(failure).not.toContain('secret-value');
    expect(failure).not.toContain('4111 1111 1111 1111');
    expect(failure).not.toContain('?token=');
    expect(sanitizeFailure('x'.repeat(400))).toHaveLength(280);
  });

  test('returns an explicit empty state when no matrix manifests exist', () => {
    const data = buildDashboardData([], ['No domain matrix manifest found.']);

    expect(data.latestMatrix).toBeNull();
    expect(data.matrixHistory).toEqual([]);
    expect(data.warnings).toContain('No domain matrix manifest found.');
  });

  test('exposes the latest weekly homepage run separately from the matrix', () => {
    const data = buildDashboardData([
      weeklyManifest('weekly-old', '2026-10-19T08:00:00.000Z', [weeklyTest('old.example.com', 'passed')]),
      weeklyManifest('weekly-new', '2026-10-20T08:00:00.000Z', [
        weeklyTest('ok.example.com', 'passed'),
        weeklyTest('blocked.example.com', 'failed', ['Error: Homepage returned HTTP 403']),
      ]),
    ]);

    expect(data.latestWeekly.runId).toBe('weekly-new');
    expect(data.latestWeekly.summary).toMatchObject({ total: 2, passed: 1, failed: 1 });
    expect(data.latestWeekly.cases[0]).toMatchObject({ domain: 'blocked.example.com', scrollVerified: false });
    expect(summarizeWeekly(weeklyManifest('weekly-pass', '2026-10-20T08:00:00.000Z', [
      weeklyTest('ok.example.com', 'passed'),
    ])).cases[0].scrollVerified).toBe(true);
  });

  test('builds daily matrix and weekly homepage trends from real run summaries', () => {
    const trends = buildTrends([
      {
        startedAt: '2026-10-20T08:00:00.000Z',
        summary: { total: 2, passed: 1, failed: 1 },
      },
      {
        startedAt: '2026-10-20T14:00:00.000Z',
        summary: { total: 1, passed: 1, failed: 0 },
      },
    ], [{
      runId: 'weekly-a',
      startedAt: '2026-10-20T16:00:00.000Z',
      summary: { total: 23, passed: 22, failed: 1 },
    }]);

    expect(trends.daily).toEqual([{
      date: '2026-10-20',
      runs: 2,
      total: 3,
      passed: 2,
      failed: 1,
    }]);
    expect(trends.weekly).toEqual([{
      runId: 'weekly-a',
      date: '2026-10-20',
      total: 23,
      passed: 22,
      failed: 1,
    }]);
  });
});
