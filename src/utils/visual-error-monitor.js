const { sanitizeErrorMessage } = require('../evidence/manifest-reporter');

function reportPageError(testInfo, source, message) {
  const timestamp = new Date().toISOString();
  const safeMessage = sanitizeErrorMessage(message)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED EMAIL]')
    .replace(/\b(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g, '[REDACTED PHONE]');
  process.stderr.write(`[${timestamp}] [${testInfo.title}] ${source}: ${safeMessage}\n`);
}

function monitorVisualPageErrors(page, testInfo) {
  page.on('pageerror', (error) => {
    reportPageError(testInfo, 'Browser runtime error', error.message);
  });

  page.on('console', (message) => {
    if (message.type() === 'error') {
      reportPageError(testInfo, 'Browser console error', message.text());
    }
  });

  page.on('requestfailed', (request) => {
    const failure = request.failure();
    let origin = 'unknown origin';
    try {
      origin = new URL(request.url()).origin;
    } catch {
      origin = 'invalid request URL';
    }
    reportPageError(
      testInfo,
      'Network request failed',
      `${request.method()} ${origin}: ${failure?.errorText || 'unknown network error'}`,
    );
  });
}

module.exports = { monitorVisualPageErrors };
