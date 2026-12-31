import { randomBytes } from 'node:crypto';
import { spawn, ChildProcess } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
const frontend = path.join(root, 'frontend');

async function stop(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
      });

      killer.on('error', () => resolve());
      killer.on('exit', () => resolve());
    });
  } else {
    child.kill('SIGTERM');
  }
}

async function ready(url: string, instance: string, child: ChildProcess) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('Server exited');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });

      if (response.ok && (await response.text()) === instance) return;
    } catch {
      // Wait only for our own server, never accept an already-running instance.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Isolated server did not become ready');
}

export default async function setup() {
  const php = process.env.REAL_STACK_PHP;
  const port = process.env.REAL_STACK_DB_PORT;
  const user = process.env.REAL_STACK_DB_USER;
  const password = process.env.REAL_STACK_DB_PASSWORD;
  const serverUuid = process.env.REAL_STACK_DB_SERVER_UUID;
  const dev = JSON.parse(readFileSync(path.join(root, 'config/dev.json'), 'utf8')) as {
    DB_PORT: string | number;
  };

  if (
    !php ||
    !path.isAbsolute(php) ||
    !port ||
    !/^[1-9][0-9]{0,4}$/.test(port) ||
    Number(port) > 65535 ||
    String(dev.DB_PORT) !== port ||
    !user ||
    !password ||
    !serverUuid ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(serverUuid)
  ) {
    throw new Error('Missing real-stack environment or MAMP port does not match config/dev.json');
  }

  const instance = randomBytes(32).toString('hex');
  const diagnosticDirectory = path.join(os.tmpdir(), 'opencode');
  mkdirSync(diagnosticDirectory, { recursive: true, mode: 0o700 });
  chmodSync(diagnosticDirectory, 0o700);
  const diagnosticLog = path.join(
    diagnosticDirectory,
    `real-stack-${randomBytes(16).toString('hex')}.log`
  );
  writeFileSync(diagnosticLog, '', { flag: 'wx', mode: 0o600 });
  const marker = `realstack-${randomBytes(16).toString('hex')}`;
  const login = `rs_${randomBytes(16).toString('hex')}`;
  const loginPassword = randomBytes(32).toString('base64url');
  const email = `${login}@example.invalid`;
  const env = { ...process.env };

  // Neither inherited overrides nor an existing Vite URL may redirect the run.
  for (const key of Object.keys(env)) {
    if (/^(DB_|VITE_|APP_ENV$|CORS_ORIGINS$)/i.test(key)) delete env[key];
  }
  Object.assign(env, {
    APP_ENV: 'ki',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_DATABASE: 'bewerbungs_test',
    DB_USER: user,
    DB_PASSWORD: password,
    REAL_STACK_DB_PORT: port,
    REAL_STACK_DB_SERVER_UUID: serverUuid,
    REAL_STACK_DIAGNOSTIC_LOG: diagnosticLog,
    REAL_STACK_INSTANCE: instance,
    REAL_STACK_MARKER: marker,
    REAL_STACK_LOGIN: login,
    REAL_STACK_PASSWORD: loginPassword,
    REAL_STACK_EMAIL: email,
    CORS_ORIGINS: 'http://127.0.0.1:43177',
    VITE_API_URL_PHP: 'http://127.0.0.1:43178',
  });
  process.env.REAL_STACK_MARKER = marker;
  process.env.REAL_STACK_LOGIN = login;
  process.env.REAL_STACK_PASSWORD = loginPassword;
  process.env.REAL_STACK_EMAIL = email;

  const backend = spawn(
    php,
    [
      '-d',
      'display_errors=0',
      '-d',
      'log_errors=0',
      '-S',
      '127.0.0.1:43178',
      path.join(frontend, 'tests/real-stack/router.php'),
    ],
    { cwd: root, env, stdio: 'ignore' }
  );

  backend.on('error', () => undefined);
  let vite: ChildProcess | undefined;

  try {
    await ready('http://127.0.0.1:43178/__real_stack_ready', instance, backend);
    const viteEnv = { ...env };

    delete viteEnv.REAL_STACK_DB_SERVER_UUID;
    vite = spawn(
      process.execPath,
      [
        path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js'),
        '--config',
        path.join(frontend, 'tests/real-stack/vite.config.ts'),
        '--host',
        '127.0.0.1',
        '--port',
        '43177',
        '--strictPort',
      ],
      { cwd: frontend, env: viteEnv, stdio: 'ignore' }
    );
    vite.on('error', () => undefined);
    await ready('http://127.0.0.1:43177/__real_stack_ready', instance, vite);
  } catch {
    if (vite) await stop(vite);
    await stop(backend);
    throw new Error('Failed to start isolated real-stack servers or verify test database');
  }

  return async () => {
    if (vite) await stop(vite);
    await stop(backend);
  };
}
