import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const port = process.env.E2E_PORT;
const testDir = process.env.GUARDED_TEST_DIR;

if (!port || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535 || !testDir) {
  throw new Error('Use the guarded runner; do not invoke this config directly.');
}
const origin = `http://localhost:${port}`;
const vite = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

export default defineConfig({
  testDir: path.resolve(testDir),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: origin,
    locale: 'de-DE',
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
    serviceWorkers: 'block',
    video: 'retain-on-failure',
    trace: 'on-first-retry',
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `"${process.execPath}" "${vite}" --host localhost --port ${port} --strictPort`,
    cwd: path.resolve(__dirname, '../..'),
    url: origin,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { VITE_API_URL_PHP: 'http://guarded-api.invalid' },
  },
});
