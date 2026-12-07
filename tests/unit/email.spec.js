const { test, expect } = require('@playwright/test');
const {
  extractLearnMoreLink,
  extractAnnualReportLink,
  extractLinkByText,
  requiredMailboxConfig,
} = require('../../src/email');

test.describe('Email validation unit tests', () => {
  test('extractLearnMoreLink parses anchor tags with Learn More text', () => {
    const html = '<div><p>Welcome!</p><a href="https://example.com/form?token=123">Click here to Learn More</a></div>';
    const link = extractLearnMoreLink(html);
    expect(link).toBe('https://example.com/form?token=123');
  });

  test('extractLearnMoreLink returns null if no Learn More link exists', () => {
    const html = '<div><p>No links here</p></div>';
    const link = extractLearnMoreLink(html);
    expect(link).toBeNull();
  });

  test('extractAnnualReportLink finds a year-specific filing CTA', () => {
    const html = '<a href="https://example.com/form">File Your 2026 Annual Report</a>';
    expect(extractAnnualReportLink(html)).toBe('https://example.com/form');
  });

  test('extractAnnualReportLink also accepts a CTA without a year', () => {
    const html = '<a href="https://example.com/form">File Your Annual Report</a>';
    expect(extractAnnualReportLink(html)).toBe('https://example.com/form');
  });

  test('extractLinkByText finds anchor tag by custom text', () => {
    const html = '<div><a href="https://example.com/confirm">Confirm Application</a></div>';
    const link = extractLinkByText(html, 'Confirm Application');
    expect(link).toBe('https://example.com/confirm');
  });

  test('requiredMailboxConfig returns boolean based on environment', () => {
    const isConfigured = requiredMailboxConfig();
    expect(typeof isConfigured).toBe('boolean');
  });
});
