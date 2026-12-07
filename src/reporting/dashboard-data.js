const ANSI_ESCAPE_PATTERN = /\u001b\[[0-?]*[ -/]*[@-~]/g;
const EXPECTED_MATRIX_CASES = require('../../config/domains').getDomains().length * 2;
const EXPECTED_WEEKLY_CASES = require('../../config/domains').getDomains().length;
const DASHBOARD_TIME_ZONE = 'America/Bogota';

function getDateInDashboardTimeZone(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DASHBOARD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

function sanitizeFailure(message) {
  return String(message || '')
    .replace(ANSI_ESCAPE_PATTERN, '')
    .replace(/\b(password|passwd|token|secret|authorization|cookie|api[_-]?key|cvv)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED CARD NUMBER]')
    .replace(/https?:\/\/[^\s"'<>]+/gi, (value) => {
      try {
        const url = new URL(value);
        return `${url.origin}${url.pathname}`;
      } catch {
        return '[URL]';
      }
    })
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 280);
}

function getAnnotation(test, type) {
  return test.annotations?.find((annotation) => annotation.type === type)?.description || null;
}

function normalizeStatus(status) {
  // Playwright registra los timeouts como `timedOut`; para el dashboard son fallos.
  return status === 'timedOut' ? 'failed' : status;
}

function getMatrixCases(manifest) {
  return (manifest.tests || [])
    .filter((test) => test.file === 'tests/domains/domain-form-coverage.spec.js')
    .map((test) => {
      const typeMatch = test.title.match(/(?:^|›\s*)(BOI|RENEW)\s+form\b/i);
      const domain = getAnnotation(test, 'domain');
      if (!typeMatch || !domain) {
        return null;
      }

      return {
        domain,
        formType: typeMatch[1].toUpperCase(),
        status: normalizeStatus(test.status),
        durationMs: Number.isFinite(test.durationMs) ? test.durationMs : 0,
        failure: test.status === 'passed' ? null : sanitizeFailure(test.errors?.[0]),
      };
    })
    .filter(Boolean);
}

function countStatuses(cases, formType) {
  const selected = cases.filter((test) => !formType || test.formType === formType);
  return {
    total: selected.length,
    passed: selected.filter(({ status }) => status === 'passed').length,
    failed: selected.filter(({ status }) => status === 'failed').length,
    skipped: selected.filter(({ status }) => status === 'skipped').length,
    other: selected.filter(({ status }) => !['passed', 'failed', 'skipped'].includes(status)).length,
  };
}

function summarizeMatrix(manifest) {
  const cases = getMatrixCases(manifest);
  return summarizeCases(cases, {
    runId: manifest.runId,
    startedAt: manifest.startedAt,
    finishedAt: manifest.finishedAt || null,
    environment: manifest.environment || 'unspecified',
    status: manifest.status || 'unknown',
  });
}

function summarizeCases(cases, metadata) {
  const evaluatedCases = new Set(cases.map(({ domain, formType }) => `${domain}:${formType}`)).size;
  return {
    ...metadata,
    evaluatedCases,
    expectedCases: EXPECTED_MATRIX_CASES,
    isComplete: evaluatedCases >= EXPECTED_MATRIX_CASES,
    summary: {
      ...countStatuses(cases),
      boi: countStatuses(cases, 'BOI'),
      renew: countStatuses(cases, 'RENEW'),
    },
    cases: cases.sort((left, right) => left.domain.localeCompare(right.domain)
      || left.formType.localeCompare(right.formType)),
  };
}

function getWeeklyCases(manifest) {
  return (manifest.tests || [])
    .filter((test) => test.file === 'tests/domains/domains-weekly.spec.js')
    .map((test) => {
      const domain = test.title.match(/weekly browser check:\s*(.+)$/i)?.[1]?.trim();
      if (!domain) return null;

      return {
        domain,
        status: normalizeStatus(test.status),
        durationMs: Number.isFinite(test.durationMs) ? test.durationMs : 0,
        failure: test.status === 'passed' ? null : sanitizeFailure(test.errors?.[0]),
        scrollVerified: test.status === 'passed',
      };
    })
    .filter(Boolean);
}

function summarizeWeekly(manifest) {
  const cases = getWeeklyCases(manifest);
  const passed = cases.filter(({ status }) => status === 'passed').length;
  const failed = cases.filter(({ status }) => status === 'failed').length;
  const skipped = cases.filter(({ status }) => status === 'skipped').length;
  return {
    runId: manifest.runId,
    startedAt: manifest.startedAt,
    finishedAt: manifest.finishedAt || null,
    environment: manifest.environment || 'unspecified',
    status: manifest.status || 'unknown',
    evaluatedCases: new Set(cases.map(({ domain }) => domain.toLowerCase())).size,
    expectedCases: EXPECTED_WEEKLY_CASES,
    isComplete: cases.length >= EXPECTED_WEEKLY_CASES,
    summary: {
      total: cases.length,
      passed,
      failed,
      skipped,
      other: cases.length - passed - failed - skipped,
    },
    cases: cases.sort((left, right) => left.domain.localeCompare(right.domain)),
  };
}

function accumulateLatestCases(matrices) {
  if (!matrices.length) return null;
  const latestCases = new Map();
  for (const matrix of matrices) {
    for (const testCase of matrix.cases) {
      const key = `${testCase.domain.toLowerCase()}:${testCase.formType}`;
      if (!latestCases.has(key)) latestCases.set(key, testCase);
    }
  }

  return summarizeCases([...latestCases.values()], {
    runId: 'domain-matrix-accumulated',
    startedAt: matrices[0].startedAt,
    finishedAt: matrices[0].finishedAt,
    environment: matrices[0].environment,
    status: 'accumulated',
    isAccumulated: true,
  });
}

function summarizeTrendDay(date, runs) {
  const summary = runs.reduce((totals, run) => ({
    runs: totals.runs + 1,
    total: totals.total + run.summary.total,
    passed: totals.passed + run.summary.passed,
    failed: totals.failed + run.summary.failed,
  }), { runs: 0, total: 0, passed: 0, failed: 0 });

  return { date, ...summary };
}

function buildTrends(matrices, weeklyRuns) {
  const dailyByDate = new Map();
  for (const matrix of matrices) {
    const date = getDateInDashboardTimeZone(matrix.startedAt);
    const runs = dailyByDate.get(date) || [];
    runs.push(matrix);
    dailyByDate.set(date, runs);
  }

  const daily = [...dailyByDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-7)
    .map(([date, runs]) => summarizeTrendDay(date, runs));

  const weekly = weeklyRuns
    .slice(0, 8)
    .reverse()
    .map((run) => ({
      runId: run.runId,
      date: getDateInDashboardTimeZone(run.startedAt),
      total: run.summary.total,
      passed: run.summary.passed,
      failed: run.summary.failed,
    }));

  return { daily, weekly };
}

function buildDashboardData(manifests, warnings = []) {
  const matrices = manifests
    .filter((manifest) => manifest.runId?.startsWith('domain-matrix-'))
    .filter((manifest) => getMatrixCases(manifest).length > 0)
    .map(summarizeMatrix)
    .sort((left, right) => String(right.startedAt).localeCompare(String(left.startedAt)));
  const today = getDateInDashboardTimeZone(new Date());
  const todaysMatrices = matrices.filter((matrix) => getDateInDashboardTimeZone(matrix.startedAt) === today);
  const accumulatedMatrix = accumulateLatestCases(todaysMatrices);
  const weeklyRuns = manifests
    .filter((manifest) => getWeeklyCases(manifest).length > 0)
    .map(summarizeWeekly)
    .sort((left, right) => String(right.startedAt).localeCompare(String(left.startedAt)));

  return {
    generatedAt: new Date().toISOString(),
    // Combina las corridas desde la más reciente: conserva casos sin repetir y
    // actualiza cada dominio/flujo con su resultado más nuevo, incluso si falló.
    latestMatrix: accumulatedMatrix,
    matrixHistory: matrices,
    latestWeekly: weeklyRuns[0] || null,
    weeklyHistory: weeklyRuns,
    trends: buildTrends(matrices, weeklyRuns),
    warnings,
  };
}

module.exports = { buildDashboardData, buildTrends, sanitizeFailure, summarizeWeekly };
