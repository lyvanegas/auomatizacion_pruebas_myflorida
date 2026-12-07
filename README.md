# MyFlorida QA Automation

Automation framework for end-to-end QA validation of MyFlorida flows, including campaigns, email, forms, signatures, domains, and payment checkpoints, without depending on the external project `sendemails`.

## Purpose

This project is an independent QA automation layer designed to validate production-like flows as a real user would, while keeping a clean separation between the system under test and the automation logic.

It focuses on:

- automated E2E checks
- repeatable validation
- evidence capture
- quality reporting
- controlled payment stop conditions
- structured environment configuration

## Independence rules

This project must not modify or reuse `sendemails` in any functional way.

Forbidden:

- editing `sendemails`
- editing files inside `sendemails/node_project`
- installing dependencies in `sendemails`
- importing logic from `sendemails`
- copying credentials, config, or runtime assumptions from that project

## Requirements

- Node.js 18+
- npm
- Chromium via Playwright

## Installation

```bash
npm install
```

If the browser is not installed yet:

```bash
npx playwright install --with-deps chromium
```

## Configuration

1. Create the environment file from the template:

```bash
cp .env.example .env
```

2. Update the values in `.env` according to the target environment.

### Example `.env`

```env
# Base URL for the target environment
BASE_URL=https://staging.example.com

# Environment name: local | development | staging | production
TEST_ENV=staging

# Optional login route when the test is configured for a real auth page
AUTH_PATH=/login

# Credentials for the real auth environment; keep them out of code
# QA_USERNAME=
# QA_PASSWORD=

# Optional custom test settings
HEADLESS=true
TEST_TIMEOUT=30000
TEST_RETRIES=1
```

> Do not assume a real production URL or domain. If the target URL is not available, use a local safe strategy or request the value from the user.

## Project structure

```text
myflorida-qa-automation/
├── AGENTS.md
├── README.md
├── package.json
├── playwright.config.js
├── .env
├── .env.example
├── .gitignore
├── config/
│   ├── campaigns.js
│   ├── domains.js
│   ├── environment.js
│   └── selectors.js
├── src/
│   ├── auth/
│   ├── campaigns/
│   ├── blasts/
│   ├── email/
│   ├── forms/
│   ├── domains/
│   ├── payment/
│   ├── evidence/
│   ├── reporting/
│   └── utils/
├── tests/
│   ├── smoke/
│   ├── authentication/
│   ├── campaigns/
│   ├── email/
│   ├── forms/
│   ├── domains/
│   └── payment/
├── test-data/
├── evidence/
├── reports/
├── docs/
└── node_modules/
```

## Core conventions

- no invented URLs, selectors, endpoints, domains, tokens, or business rules
- no destructive tests on production without authorization
- use Playwright locators like `getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`, and `getByTestId`
- validate each phase before moving to the next one
- keep evidence, logs, and screenshots for every failed flow
- never store secrets in code, logs, screenshots, or reports

### Domain inventory

The editable domain inventory is in `config/domains.js`. Add a `{ domain, group }` entry to `DEFAULT_DOMAINS` to include a domain, or edit/remove an entry to change the inventory. Use the complete hostname without a protocol (for example, `www.example.com`) and a `FL`, `USA`, or `UNSPECIFIED` group. This list is inventory only; it does not claim that a domain is official or that its BOI/RENEW forms have passed validation.

Run the weekly browser-based domain check with `npm run test:domains:weekly`. It opens each configured HTTPS domain in Chromium and waits for the page load event, then checks the HTTP response, completed document state, visible page text, eager image loads, and browser JavaScript errors. It records the tested URL, response status, load details, and any failure information in the Playwright report and per-test attachment. Use `npm run test:domains:weekly:visual` to run it headed. This check is separate from the BOI and RENEW form flows and does not submit forms. The domains `myfloridacorporationfilingusa.com` and `corporatefilingusa.com` are temporarily excluded from the inventory; the latter returned a Cloudflare HTTP 403 verification page during the automated browser check.

Run the BOI/RENEW domain form matrix visually with `npm run test:domains:matrix:visual`. It runs sequentially in headed Chromium for each configured domain, shows per-case progress, pauses five seconds at form, signature, and payment-gate review points, and completes each QA form only up to the payment gate. It uses today's matching BOI email and an unused RENEW email from the saved QA run; it does not create a blast. Card/CVV fields must remain empty and Pay is never clicked. Screenshots, video, traces, and Playwright's automatic failure snapshots are disabled to avoid persisting form contents or tokenized CTA URLs.

## Execution

### Run the smoke test

```bash
npm run test:smoke
```

### Run the full suite

```bash
npm test
```

### Run MCA, BOI and RENEW with one login

```bash
npm run test:campaign-flows:shared-session
```

This dedicated runner logs in once, stores browser state under the ignored `playwright/.auth/` directory, then runs MCA, BOI and RENEW as separate tests in serial order using that state. The `:visual` variant runs headed. These E2E flows create and start blasts, so run them only when the selected QA recipients are authorized.

For an individual MCA, BOI or RENEW visual flow, first run `npm run test:login:success:visual`, then run its `test:mca:complete:visual`, `test:boi:complete:visual` or `test:renew:complete:visual` command. Each command reuses the saved login state and starts at Campaigns without logging in again. The MCA flow displays email-prefilled data for five seconds, replaces the company name, and fills only blank fields while preserving other values. BOI clears visible fields after preview and fills them with QA data; RENEW preserves email-prefilled values before filling its designated QA fields. Form sections and signatures also pause for five seconds for visual review. Browser runtime, console and network errors are timestamped and written to the terminal as they occur. At the payment gateway, these individual visual commands wait 30 seconds so an operator can briefly review or manually enter payment-form data. The test never fills those fields or clicks Pay. During this manual-entry window, screenshots, video, traces, and Playwright failure snapshots are disabled; use only an authorized test environment and never submit a real payment.

The BOI form visual review uses the test identification image configured by `BOI_TEST_ID_IMAGE_PATH`, first displays email-prefilled fields for five seconds, clears visible fields, then fills the form with QA-only values prefixed by `test --`. Form sections and signatures pause for five seconds; the payment gate pauses for 30 seconds. The operator may manually enter payment-form data during that window, but must not click Pay; no real payment may be submitted. These review timings apply to individual visual BOI, RENEW and MCA form flows only, not the domain matrix or shared-session runner.

### Open the HTML report

```bash
npx playwright show-report
```

## Smoke test goal

The first test must confirm only the following:

1. Playwright works
2. Chromium can launch
3. a page can be opened
4. the test executes successfully
5. the report is generated

## Payment gate rules

This automation must not complete real payments.

It must stop before:

- entering card number
- entering CVV
- submitting payment
- confirming a real transaction

When the flow reaches that point, the status must be:

`PAYMENT_READY_FOR_MANUAL_VALIDATION`

## Evidence and reporting

Each Playwright run stores its screenshots, traces, videos, and test attachments in a unique `evidence/runs/<run-id>/artifacts/` directory. A `manifest.json` in the same run directory summarizes each test's status, duration, environment, source location, annotations, errors, and links to its artifacts. Error messages in the manifest redact common secret fields, card-number-shaped values, and URL query strings. The directory is ignored by Git so generated evidence and potentially sensitive page content are not committed.

The run also generates a `summary.md` from the same manifest data. It reports one final result per unique test, counts by test area, additional retry attempts, flaky tests, failure details, and relative links to the corresponding evidence. Individual attempts remain available in the manifest. The Playwright reporters also generate:

- JSON output
- Playwright HTML report

The summary, manifest, HTML report, and attached artifacts should help answer:

- what happened
- when it happened
- which test failed
- where it failed
- in which environment
- which campaign was involved, when identified by the test title or annotations
- which error occurred

Run local unit tests or the local smoke test to verify evidence generation without interacting with campaign or payment flows. The HTML report is available with `npx playwright show-report`.

The weekly domain browser check opens each configured homepage, validates its initial document, scrolls to the bottom to trigger content loaded below the fold, and fails if the final bottom position or any image load is incomplete.

## Local QA dashboard

Start the local dashboard with:

```bash
npm run dashboard
```

Open `http://127.0.0.1:4174`. The top section reads the current blast list through a logged-in, read-only browser session, selects the source list's `All` status filter, and shows blasts created today in the `America/Bogota` time zone: domain, status, state, type, Data From, quantity, and the full displayed creation date. It requests up to 500 rows per page when that option is available. Domain and state are joined from the campaign list by campaign ID; unavailable campaign values are left blank rather than inferred. This view requires `BASE_URL`, `QA_USERNAME`, and `QA_PASSWORD` in `.env`.

The dashboard also reads the manifests for `domain-matrix-*` and weekly homepage runs, selects the most recent run of each type, and lets you switch between available histories. The summary grid shows today's BOI/RENEW matrix, today's weekly domain review when available, today's RUNNING blasts, and the combined quality percentage for today's evaluated tests. The page also shows BOI/RENEW results per domain, the weekly homepage result including whether the scroll-to-bottom validation passed, daily/weekly QA trend charts, and a read-only stacked chart of blasts found during the last seven days grouped by displayed creation date and status. The blast history uses the same logged-in browser read-only query as today's view and includes all statuses returned by the source list; it does not infer a sent status from `RUNNING`. It supports search and status filters for the matrix. It does not read `test-results/results.json`, display artifact links, or reveal full CTA URLs. The server listens on loopback only; set `DASHBOARD_PORT` to use another local port. Refreshing the page or using the refresh button re-reads the blast list and evidence manifests; the dashboard does not create, start, pause, or edit blasts.

The manually confirmed BOI cases appear in a separate section and do not override their automated status. Payments are never performed by the dashboard.

## Test-case scheme

The following scheme is the recommended baseline for the suite:

| ID | Area | Description | Status |
| --- | --- | --- | --- |
| TC-ENV-001 | Environment | Validate target environment configuration | Planned |
| TC-AUTH-001 | Authentication | Successful login flow | Planned |
| TC-AUTH-002 | Authentication | Failed login flow | Planned |
| TC-MCA-001 | Campaign | Access MCA campaign flow | Planned |
| TC-MCA-002 | Campaign | Validate email for MCA | Planned |
| TC-MCA-003 | Campaign | Open MCA form | Planned |
| TC-MCA-004 | Campaign | Complete MCA form | Planned |
| TC-MCA-005 | Campaign | Validate MCA signature | Planned |
| TC-MCA-006 | Campaign | Reach payment gate in MCA | Planned |
| TC-MCA-007 | Campaign | Stop before payment in MCA | Planned |
| TC-BOI-001 | Campaign | Access BOI campaign flow | Planned |
| TC-BOI-002 | Campaign | Validate email for BOI | Planned |
| TC-BOI-003 | Campaign | Open BOI form | Planned |
| TC-BOI-004 | Campaign | Complete BOI form | Planned |
| TC-BOI-005 | Campaign | Validate BOI signature | Planned |
| TC-BOI-006 | Campaign | Reach payment gate in BOI | Planned |
| TC-BOI-007 | Campaign | Stop before payment in BOI | Planned |
| TC-RENEW-001 | Campaign | Access RENEW campaign flow | Planned |
| TC-RENEW-002 | Campaign | Validate email for RENEW | Planned |
| TC-RENEW-003 | Campaign | Open RENEW form | Planned |
| TC-RENEW-004 | Campaign | Complete RENEW form | Planned |
| TC-RENEW-005 | Campaign | Validate RENEW signature | Planned |
| TC-RENEW-006 | Campaign | Reach payment gate in RENEW | Planned |
| TC-RENEW-007 | Campaign | Stop before payment in RENEW | Planned |
| TC-DOMAIN-001 | Domain | Validate configured domain set | Planned |
| TC-REPORT-001 | Reporting | Validate HTML and JSON reports are generated | Planned |

## Roadmap

1. base project + Playwright
2. environment + configuration
3. authentication
4. campaigns
5. blasts
6. email validation
7. forms
8. signature validation
9. domain validation
10. payment gate
11. evidence management
12. reporting
13. QA dashboard
14. integration of results / API

## Definition of done

A task is complete only when:

- code is implemented
- the relevant test executes successfully
- errors were corrected
- the structure remains coherent
- no secrets are exposed
- a user can reproduce the result

## Final rule

This project is `myflorida-qa-automation`. The project `sendemails` is external and must not be touched.

The automation must remain independent, modular, secure, consistent, and incremental.
# auomatizacion_pruebas_myflorida
