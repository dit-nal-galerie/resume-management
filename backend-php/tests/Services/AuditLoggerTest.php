<?php

declare(strict_types=1);

use App\Services\AuditLogger;
use PHPUnit\Framework\TestCase;

/**
 * S-08: AuditLogger – INSERT in audit_log + einheitliche JSON-Zeile via
 * error_log mit demselben Payload. Geprüft wird:
 * - Pflichtfall: Row mit action + loginid nach log()
 * - PII-Allowlist je Action (password/email/name/Tokens nie in meta)
 * - ip_hash: SHA-256, deterministisch, nie Klartext (GDPR)
 * - Fehlerisolierung: DB-Fehler darf den Haupt-Flow nie brechen
 */
class AuditLoggerTest extends TestCase
{
  use TestHelpers;

  private PDO $pdo;
  private AuditLogger $logger;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

    // Gemeinsames SQLite-Schema (inkl. audit_log) wie die anderen Service-Tests.
    $ddl = file_get_contents(__DIR__ . '/../schema.sql');
    $this->pdo->exec($ddl);

    $this->logger = new AuditLogger($this->pdo);
  }

  /** Fängt error_log() ab (gleiches Prinzip wie UserControllerTest). */
  private function captureErrorLog(callable $fn): array
  {
    $logFile = tempnam(sys_get_temp_dir(), 's08log');
    $previous = ini_get('error_log');
    ini_set('error_log', $logFile);

    try {
      $result = $fn();
    } finally {
      ini_set('error_log', $previous === false ? '' : $previous);
    }

    $logged =
      is_string($logFile) && file_exists($logFile) ? (string) file_get_contents($logFile) : '';
    if (is_string($logFile) && file_exists($logFile)) {
      unlink($logFile);
    }

    return [$result, $logged];
  }

  /** Die Audit-JSON-Zeile aus dem error_log-Output (zeilenweise). */
  private function auditPayload(string $logged): array
  {
    foreach (explode("\n", $logged) as $line) {
      // PHP prefixt error_log-Dateizeilen mit "[<datum>] " – erst ab der
      // ersten geschweiften Klammer parsen.
      $start = strpos($line, '{');
      if ($start === false) {
        continue;
      }

      $decoded = json_decode(substr($line, $start), true);
      if (is_array($decoded) && array_key_exists('action', $decoded)) {
        return $decoded;
      }
    }

    return [];
  }

  private function rows(): array
  {
    return $this->pdo->query('SELECT * FROM audit_log ORDER BY id')->fetchAll();
  }

  /* ---------------------------------------------------------------------
   * Pflichtfall: Row schreiben (action + loginid)
   * ------------------------------------------------------------------- */

  public function testLogWritesAuditRowAndMatchingJsonLine(): void
  {
    [, $logged] = $this->captureErrorLog(
      fn() => $this->logger->log(1, 'login', '203.0.113.7', 'PHPUnit-UA/1.0'),
    );

    $rows = $this->rows();
    $this->assertCount(1, $rows);
    $this->assertSame('login', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);
    $this->assertSame('PHPUnit-UA/1.0', $rows[0]['user_agent']);
    $this->assertNotEmpty($rows[0]['created_at']);

    // (b) Einheitliche JSON-Zeile mit demselben Payload wie die DB-Zeile.
    $payload = $this->auditPayload($logged);
    $this->assertSame('login', $payload['action']);
    $this->assertSame(1, $payload['loginid']);
    $this->assertSame($rows[0]['ip_hash'], $payload['ip_hash']);
    $this->assertSame('PHPUnit-UA/1.0', $payload['user_agent']);
  }

  /* ---------------------------------------------------------------------
   * PII-Allowlist je Action (Whitelist statt Blacklist)
   * ------------------------------------------------------------------- */

  public function testLogFiltersPiiFromMetaUsingActionAllowlist(): void
  {
    $meta = [
      'reason' => 'wrong_password', // erlaubt für login
      'password' => 'geheim123', // nie erlaubt
      'email' => 'john@example.com', // nie erlaubt
      'name' => 'John Doe', // nie erlaubt
      'token' => 'secret-token', // nie erlaubt
      'nested' => ['email' => 'inner@example.com'], // Arrays nie (verschachtelte PII)
    ];

    [, $logged] = $this->captureErrorLog(fn() => $this->logger->log(1, 'login', null, null, $meta));

    $rows = $this->rows();
    $this->assertCount(1, $rows);

    $stored = json_decode((string) $rows[0]['meta'], true);
    $this->assertSame(['reason' => 'wrong_password'], $stored);

    // Weder DB-Zeile noch JSON-Log enthalten PII-Werte.
    $everything = (string) $rows[0]['meta'] . $logged;
    $this->assertStringNotContainsString('geheim123', $everything);
    $this->assertStringNotContainsString('john@example.com', $everything);
    $this->assertStringNotContainsString('John Doe', $everything);
    $this->assertStringNotContainsString('secret-token', $everything);
    $this->assertStringNotContainsString('inner@example.com', $everything);
  }

  public function testLogDropsMetaCompletelyForUnknownAction(): void
  {
    // Fail-closed: unbekannte Action → keine Allowlist → meta vollständig raus.
    [, $logged] = $this->captureErrorLog(
      fn() => $this->logger->log(1, 'some_new_action', null, null, ['secret' => 'wert']),
    );

    $rows = $this->rows();
    $this->assertCount(1, $rows);
    $this->assertNull($rows[0]['meta']);
    $this->assertStringNotContainsString('wert', $logged);
  }

  /* ---------------------------------------------------------------------
   * ip_hash: nur SHA-256, deterministisch, nie Klartext (GDPR)
   * ------------------------------------------------------------------- */

  public function testIpHashIsSha256DeterministicAndNeverPlaintext(): void
  {
    $this->captureErrorLog(function (): void {
      $this->logger->log(1, 'login', '203.0.113.7', null);
      $this->logger->log(1, 'login', '203.0.113.7', null);
      $this->logger->log(1, 'login', '198.51.100.9', null);
      $this->logger->log(null, 'logout', null, null); // ohne IP → kein Hash
    });

    $rows = $this->rows();
    $this->assertCount(4, $rows);

    // Deterministisch: gleiche IP → gleicher Hash; andere IP → anderer Hash.
    $this->assertSame($rows[0]['ip_hash'], $rows[1]['ip_hash']);
    $this->assertNotSame($rows[0]['ip_hash'], $rows[2]['ip_hash']);

    foreach ([$rows[0]['ip_hash'], $rows[1]['ip_hash'], $rows[2]['ip_hash']] as $hash) {
      $this->assertMatchesRegularExpression('/^[0-9a-f]{64}$/', (string) $hash);
      $this->assertStringNotContainsString('203.0.113.7', (string) $hash);
      $this->assertStringNotContainsString('198.51.100.9', (string) $hash);
    }

    // Keine IP → kein Hash (NULL), keine Klartext-IP in der Zeile.
    $this->assertNull($rows[3]['ip_hash']);
  }

  /* ---------------------------------------------------------------------
   * Fehlerisolierung: DB-Failure bricht den Haupt-Flow nie
   * ------------------------------------------------------------------- */

  public function testDatabaseFailureDoesNotThrow(): void
  {
    $broken = new PDO('sqlite::memory:'); // bewusst ohne audit_log-Tabelle
    $logger = new AuditLogger($broken);

    // Darf keine Exception werfen – sonst brechen Login/Consent/Status-Flows.
    [, $logged] = $this->captureErrorLog(fn() => $logger->log(1, 'login', null, null));

    $this->assertStringContainsString('[AuditLogger] insert failed', $logged);
    // Die JSON-Zeile entsteht trotzdem (Payload vollständig).
    $payload = $this->auditPayload($logged);
    $this->assertSame('login', $payload['action']);
    $this->assertSame(1, $payload['loginid']);
  }

  /* ---------------------------------------------------------------------
   * Nebenfälle
   * ------------------------------------------------------------------- */

  public function testUserAgentIsTruncatedTo255Chars(): void
  {
    $long = str_repeat('a', 300);
    $this->captureErrorLog(fn() => $this->logger->log(1, 'login', null, $long));

    $rows = $this->rows();
    $this->assertSame(255, strlen((string) $rows[0]['user_agent']));
  }

  public function testLogRequestExtractsIpAndUserAgentFromRequest(): void
  {
    $request = (new \Slim\Psr7\Factory\ServerRequestFactory())
      ->createServerRequest('POST', '/login', ['REMOTE_ADDR' => '203.0.113.7'])
      ->withHeader('User-Agent', 'PHPUnit-UA/2.0');

    [, $logged] = $this->captureErrorLog(fn() => $this->logger->logRequest($request, 1, 'login'));

    $rows = $this->rows();
    $this->assertSame('PHPUnit-UA/2.0', $rows[0]['user_agent']);
    $this->assertMatchesRegularExpression('/^[0-9a-f]{64}$/', (string) $rows[0]['ip_hash']);
    $this->assertStringNotContainsString('203.0.113.7', (string) $rows[0]['ip_hash']);
    $this->assertStringNotContainsString('203.0.113.7', $logged);
    $this->assertSame($rows[0]['ip_hash'], $this->auditPayload($logged)['ip_hash']);
  }
}
