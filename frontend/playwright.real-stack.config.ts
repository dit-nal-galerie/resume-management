import { defineConfig, devices } from '@playwright/test';

// Deliberately separate from the mocked suite and its reusable webServer.
export default defineConfig({
  testDir: './tests/real-stack',
  testMatch: 'career.spec.ts',
  globalSetup: './tests/real-stack/setup.ts',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:43177',
    locale: 'de-DE',
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },
});
