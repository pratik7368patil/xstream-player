import { defineConfig, devices } from '@playwright/test';

// Browser tests run against the built outputs. Build first: npm run test:browser does.
export default defineConfig({
  testDir: 'test/browser',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node test/server.mjs 4173 4174',
    url: 'http://127.0.0.1:4173/test/pages/standalone.html',
    reuseExistingServer: true,
  },
  projects: [
    // Installed Chrome: Playwright's own Chromium may lack H.264 and AAC.
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
