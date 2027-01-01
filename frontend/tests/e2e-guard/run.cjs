/* global require, __dirname, process */
/* eslint @typescript-eslint/no-require-imports: "off" */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const tests = path.resolve(__dirname, '..');
const source = path.join(tests, 'e2e');
const port = process.env.GUARDED_E2E_PORT || '43179';

if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535 || port === '8888' || port === '3000') {
  throw new Error('GUARDED_E2E_PORT must be a valid dedicated port other than 3000 or 8888.');
}

// Keep the same depth as tests/e2e so existing relative imports retain their meaning.
const mirror = fs.mkdtempSync(path.join(tests, '.guarded-e2e-'));

try {
  const fixture = path.join(__dirname, 'fixture').replace(/\\/g, '/');

  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!entry.isFile()) throw new Error(`Unsupported E2E entry: ${entry.name}`);
    const input = fs.readFileSync(path.join(source, entry.name));

    if (!entry.name.endsWith('.spec.ts')) {
      fs.writeFileSync(path.join(mirror, entry.name), input);
      continue;
    }
    const text = input.toString('utf8');
    let rewritten = text.replace(/(from\s+['"])@playwright\/test(['"])/g, `$1${fixture}$2`);

    // This spec's own context catch-all would otherwise swallow blocked requests
    // before the earlier guard can record them as test failures.
    if (entry.name === 'profile-skills.spec.ts') {
      const before = rewritten;

      rewritten = rewritten.replace(
        "return route.abort('blockedbyclient');",
        'return route.fallback();'
      );
      if (before === rewritten)
        throw new Error('Review profile-skills context guard before running.');
    }
    if (
      rewritten === text ||
      /(?:from\s+|require\s*\(\s*)['"]@playwright\/test['"]/.test(rewritten)
    ) {
      throw new Error(`Cannot safely install guard in ${entry.name}`);
    }
    fs.writeFileSync(path.join(mirror, entry.name), rewritten);
  }
  const cli = require.resolve('@playwright/test/cli');
  const result = spawnSync(
    process.execPath,
    [
      cli,
      'test',
      '--config',
      path.join(__dirname, 'playwright.config.ts'),
      ...process.argv.slice(2),
    ],
    {
      cwd: path.resolve(__dirname, '../..'),
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_PORT: port,
        GUARDED_TEST_DIR: mirror,
        VITE_API_URL_PHP: 'http://guarded-api.invalid',
      },
    }
  );

  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  fs.rmSync(mirror, { recursive: true, force: true });
}
