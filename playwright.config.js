import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45000,
  expect: {
    timeout: 10000,
  },
  use: {
    baseURL: 'http://localhost:3000',
    headless: true,
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined),
    acceptDownloads: true,
    trace: 'on-first-retry',
  },
  webServer: {
    command: process.env.PLAYWRIGHT_WEB_COMMAND || 'npm run dev:client',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
