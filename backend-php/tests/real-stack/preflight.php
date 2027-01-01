<?php

declare(strict_types=1);

use AppTests\Support\CareerRaceMySqlTestGuard;

require_once __DIR__ . '/../Support/CareerRaceMySqlTestGuard.php';

/**
 * Validate real-stack target settings without opening a connection.
 *
 * @return array{host: string, database: string, port: string, expectedUuid: string}
 */
function realStackPreflightConfiguration(array $environment): array
{
  $host = $environment['REAL_STACK_DB_HOST'] ?? '127.0.0.1';
  $database = $environment['REAL_STACK_DB_NAME'] ?? 'bewerbungs_test';
  $port = $environment['REAL_STACK_DB_PORT'] ?? '8889';
  $expectedUuid = $environment['REAL_STACK_EXPECTED_SERVER_UUID'] ?? null;

  if ($host !== '127.0.0.1') {
    throw new RuntimeException('REAL_STACK_DB_HOST must be 127.0.0.1.');
  }
  if ($port === '' || !ctype_digit($port) || (int) $port < 1 || (int) $port > 65535) {
    throw new RuntimeException('REAL_STACK_DB_PORT must be a valid TCP port.');
  }

  CareerRaceMySqlTestGuard::assertConfiguration($database, $host, $port, $expectedUuid);

  return [
    'host' => $host,
    'database' => $database,
    'port' => $port,
    'expectedUuid' => trim((string) $expectedUuid),
  ];
}

function runRealStackPreflight(array $environment): int
{
  try {
    $configuration = realStackPreflightConfiguration($environment);
    if (($environment['REAL_STACK_MYSQL'] ?? null) !== '1') {
      throw new RuntimeException('REAL_STACK_MYSQL=1 opt-in is required.');
    }

    $user = $environment['REAL_STACK_DB_USER'] ?? '';
    $password = $environment['REAL_STACK_DB_PASSWORD'] ?? '';
    if ($user === '' || $password === '') {
      throw new RuntimeException('REAL_STACK_DB_USER and REAL_STACK_DB_PASSWORD are required.');
    }

    $pdo = new PDO(
      sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $configuration['host'],
        $configuration['port'],
        $configuration['database'],
      ),
      $user,
      $password,
      [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_NUM,
        PDO::ATTR_EMULATE_PREPARES => false,
      ],
    );
    CareerRaceMySqlTestGuard::assertSafe(
      $pdo,
      '1',
      $configuration['database'],
      $configuration['host'],
      $configuration['port'],
      $configuration['expectedUuid'],
    );

    fwrite(
      STDOUT,
      "real-stack MySQL target verified: 127.0.0.1:{$configuration['port']}/bewerbungs_test\n",
    );
    return 0;
  } catch (Throwable $error) {
    fwrite(STDERR, 'real-stack preflight rejected (' . get_class($error) . ").\n");
    return 1;
  }
}

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
  exit(runRealStackPreflight($_ENV + $_SERVER + getenv()));
}
