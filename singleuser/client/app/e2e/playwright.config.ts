// The browser tests, which npm run e2e runs (run.ts): the app's flows on one release
// build, in the three browsers the app supports. global-setup.ts builds the release; fixtures.ts serves it.
import { defineConfig } from '@playwright/test';

// The smoke set, which npm run e2e:smoke runs in Chromium: quick flows, about a minute
// together, along the app's main paths, for a check before a push. Every test runs in the three
// browsers in CI's slow suite. A pattern that no longer matches a title drops its test from the set.
const SMOKE = [
  /a new visitor opens a sample, changes an input that Python recomputes/,
  /the home leads with the prompt on a first visit/,
  /DIY from scratch, on the first visit, opens an empty dagboard/,
  /a library brick's link, with a dot in its last part/,
  /the AI key, remembered, is in sessionStorage and localStorage/,
  /a frame is sandboxed, in an opaque origin, under its own policy/,
  /the SDK's example draws in its frame/,
];

export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  grep: process.env.E2E_SMOKE ? SMOKE : undefined,
  globalSetup: './global-setup.ts',
  // One test at a time: each starts Pyodide, and the timings need the machine to themselves
  workers: 1,
  // Each test is a group of its own, so the shards can split a file's tests. One worker still
  // runs them in order
  fullyParallel: true,
  // Python's first compute in a new profile takes a while, the slower browsers' especially
  timeout: 180_000,
  expect: { timeout: 60_000 },
  forbidOnly: !!process.env.CI,
  outputDir: '../test-results',
  // shards.ts deals a browser's tests out to --shard's shards in turn
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }], ['./shards.ts']],
  use: {
    // As browser:pyodide starts the browser, so a brick's UTC and the page's zone differ
    timezoneId: 'America/New_York',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
