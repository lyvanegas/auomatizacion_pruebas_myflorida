const { test, expect } = require('@playwright/test');
const { getDomains } = require('../../config/domains');

test.use({ ignoreHTTPSErrors: false });

const domains = getDomains();

for (const { domain, group } of domains) {
  test(`weekly browser check: ${domain}`, async ({ page }, testInfo) => {
    test.setTimeout(60000);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    let stage = 'opening homepage';
    const initialUrl = `https://${domain}`;
    const result = {
      domain,
      group,
      initialUrl,
      status: 'RUNNING',
    };

    try {
      const homepageResponse = await page.goto(initialUrl, {
        waitUntil: 'load',
        timeout: 45000,
      });
      expect(homepageResponse, `No document response received from ${domain}`).not.toBeNull();
      expect(homepageResponse.status(), `Homepage returned HTTP ${homepageResponse.status()} for ${domain}`)
        .toBeLessThan(400);

      stage = 'validating loaded page content';
      await expect(page.locator('body')).toBeVisible();
      const homepageTitle = (await page.title()).trim();
      const homepageText = (await page.locator('body').innerText()).trim();
      expect(homepageTitle, `Homepage title is empty for ${domain}`).not.toBe('');
      expect(homepageText.length, `Homepage has no visible text content for ${domain}`).toBeGreaterThan(20);
      const pageLoadDetails = await page.evaluate(() => ({
        readyState: document.readyState,
        imageCount: document.images.length,
        loadedImageCount: [...document.images].filter((image) => image.complete && image.naturalWidth > 0).length,
        failedEagerImageCount: [...document.images]
          .filter((image) => image.loading !== 'lazy' && image.complete && image.naturalWidth === 0)
          .length,
      }));
      expect(pageLoadDetails.readyState, `Document did not finish loading for ${domain}`).toBe('complete');
      expect(
        pageLoadDetails.failedEagerImageCount,
        `One or more non-lazy images failed to load for ${domain}`,
      ).toBe(0);

      stage = 'scrolling through the complete homepage';
      const scrollDetails = await page.evaluate(async () => {
        const scrollingElement = document.scrollingElement || document.documentElement;
        const previousScrollBehavior = scrollingElement.style.scrollBehavior;
        scrollingElement.style.scrollBehavior = 'auto';
        let previousHeight = 0;
        let stableHeightChecks = 0;

        for (let attempt = 0; attempt < 30 && stableHeightChecks < 2; attempt += 1) {
          window.scrollTo({ top: scrollingElement.scrollHeight, behavior: 'auto' });
          await new Promise((resolve) => setTimeout(resolve, 250));
          const currentHeight = scrollingElement.scrollHeight;
          stableHeightChecks = currentHeight === previousHeight ? stableHeightChecks + 1 : 0;
          previousHeight = currentHeight;
        }

        window.scrollTo({ top: scrollingElement.scrollHeight, behavior: 'auto' });
        await new Promise((resolve) => setTimeout(resolve, 500));

        const remainingScroll = Math.max(
          0,
          scrollingElement.scrollHeight
            - (scrollingElement.scrollTop + scrollingElement.clientHeight),
        );

        const details = {
          viewportHeight: scrollingElement.clientHeight,
          documentHeight: scrollingElement.scrollHeight,
          scrollTop: scrollingElement.scrollTop,
          remainingScroll,
          reachedBottom: remainingScroll <= 8,
          imageCount: document.images.length,
          loadedImageCount: [...document.images]
            .filter((image) => image.complete && image.naturalWidth > 0)
            .length,
          failedImageCount: [...document.images]
            .filter((image) => image.complete && image.naturalWidth === 0)
            .length,
        };
        scrollingElement.style.scrollBehavior = previousScrollBehavior;
        return details;
      });
      result.scroll = scrollDetails;
      expect(scrollDetails.reachedBottom, `Homepage bottom was not reached for ${domain}`).toBe(true);
      expect(
        scrollDetails.failedImageCount,
        `One or more images failed after scrolling through ${domain}`,
      ).toBe(0);

      result.homepageStatus = homepageResponse.status();
      result.homepageTitle = homepageTitle;
      result.homepageUrl = new URL(page.url()).origin + new URL(page.url()).pathname;
      const finalUrl = new URL(page.url());
      expect(
        pageErrors,
        `Uncaught browser JavaScript errors on ${domain}: ${pageErrors.join(' | ')}`,
      ).toEqual([]);

      result.documentReadyState = pageLoadDetails.readyState;
      result.visibleTextLength = homepageText.length;
      result.imageCount = pageLoadDetails.imageCount;
      result.loadedImageCount = pageLoadDetails.loadedImageCount;
      result.finalUrl = `${finalUrl.origin}${finalUrl.pathname}`;
      result.status = 'PASSED';
      console.log(`DOMAIN_CHECK_RESULT=${JSON.stringify(result)}`);
    } catch (error) {
      result.status = 'FAILED';
      result.failedAt = stage;
      result.finalUrl = `${new URL(page.url()).origin}${new URL(page.url()).pathname}`;
      result.error = error.message;
      result.pageErrors = pageErrors;
      console.error(`DOMAIN_CHECK_RESULT=${JSON.stringify(result)}`);
      throw new Error(`Domain ${domain} failed while ${stage}: ${error.message}`, { cause: error });
    } finally {
      await testInfo.attach('domain-check-result.json', {
        body: Buffer.from(JSON.stringify(result, null, 2)),
        contentType: 'application/json',
      });
    }
  });
}
