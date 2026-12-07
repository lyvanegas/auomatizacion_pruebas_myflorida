const { test, expect } = require('@playwright/test');
const { DEFAULT_DOMAINS, getDomains } = require('../../config/domains');

test.describe('Domain configuration', () => {
  test('contains the domains from the tracking sheet with editable group metadata', () => {
    expect(DEFAULT_DOMAINS).toHaveLength(23);
    expect(DEFAULT_DOMAINS.filter(({ group }) => group === 'FL')).toHaveLength(10);
    expect(DEFAULT_DOMAINS.filter(({ group }) => group === 'USA')).toHaveLength(13);
    expect(DEFAULT_DOMAINS).not.toContainEqual({
      domain: 'myfloridacorporationfilingusa.com',
      group: 'UNSPECIFIED',
    });
    expect(DEFAULT_DOMAINS).toContainEqual({
      domain: 'corporatefilingusa.com',
      group: 'USA',
    });
    expect(new Set(DEFAULT_DOMAINS.map(({ domain }) => domain)).size).toBe(DEFAULT_DOMAINS.length);
    expect(DEFAULT_DOMAINS.every(({ domain }) => /^[a-z0-9-]+\.com$/.test(domain))).toBe(true);
  });

  test('returns copies so test code cannot mutate the configured list', () => {
    const domains = getDomains();
    domains[0].domain = 'changed.example';
    domains.pop();

    expect(getDomains()).toHaveLength(23);
    expect(getDomains()[0].domain).toBe('myfloridacorporatefilings.com');
  });

  test('can return domains by sheet group', () => {
    expect(getDomains('FL')).toHaveLength(10);
    expect(getDomains('USA')).toHaveLength(13);
    expect(getDomains('UNSPECIFIED')).toHaveLength(0);
    expect(getDomains('UNKNOWN')).toEqual([]);
  });
});
