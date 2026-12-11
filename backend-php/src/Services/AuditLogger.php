<?php
namespace App\Services;

use PDO;
use Psr\Http\Message\ServerRequestInterface as Request;

/**
 * S-08: Audit-Log – schreibt sicherheitsrelevante Ereignisse.
 *
 * Verantwortung (SRP): ausschließlich das Schreiben von Audit-Ereignissen –
 * eine Zeile in audit_log UND eine einheitliche JSON-Zeile via error_log mit
 * demselben Payload. Kein Lesen, kein Aggregieren, kein Response-Verhalten.
 *
 * PII-Sperre: meta wird je Action über eine Allowlist (Whitelist) gefiltert
 * und NICHT über eine Blacklist – unbekannte oder sensible Keys erreichen so
 * nie Datenbank oder Log. Bei unbekannten Actions greift fail-closed: meta
 * wird vollständig verworfen. Werte müssen skalar sein (int/float/bool/
 * string); Arrays/Objekte werden nie übernommen (verschachtelte PII).
 *
 * GDPR: die IP wird nur als SHA-256-Hash abgelegt (ip_hash), niemals als
 * Klartext – auch nicht in der error_log-Zeile.
 */
class AuditLogger
{
  /**
   * Erlaubte meta-Keys je Action (Allowlist statt Blacklist).
   *
   * login            → reason (unknown_user | wrong_password | profile_missing)
   * logout           → (keine Meta-Daten)
   * password_change  → via (profile | reset)
   * consent_grant    → analytics, version
   * consent_withdraw → analytics
   * status_change    → resumeId, from, to
   *
   * @var array<string, list<string>>
   */
  private const META_ALLOWLIST = [
    'login' => ['reason'],
    'logout' => [],
    'password_change' => ['via'],
    'consent_grant' => ['analytics', 'version'],
    'consent_withdraw' => ['analytics'],
    'status_change' => ['resumeId', 'from', 'to'],
  ];

  public function __construct(private PDO $db) {}

  /**
   * Schreibt ein Audit-Ereignis: (a) INSERT in audit_log, (b) eine
   * einheitliche JSON-Zeile via error_log mit demselben Payload.
   * Alle Fehler werden abgefangen – der Haupt-Flow darf nie brechen.
   *
   * @param array<string, mixed>|null $meta wird vor dem Schreiben allowlist-gefiltert
   */
  public function log(
    ?int $loginid,
    string $action,
    ?string $ip,
    ?string $userAgent,
    ?array $meta = null,
  ): void {
    try {
      $payload = [
        'loginid' => $loginid,
        'action' => $action,
        'ip_hash' => $this->hashIp($ip),
        'user_agent' => $userAgent === null ? null : mb_substr($userAgent, 0, 255),
        'meta' => $this->filterMeta($action, $meta),
        'created_at' => date('Y-m-d H:i:s'),
      ];

      // (a) INSERT – Fehler dürfen den Haupt-Flow nicht brechen.
      try {
        $stmt = $this->db->prepare(
          'INSERT INTO audit_log (loginid, action, ip_hash, user_agent, meta, created_at)
           VALUES (:loginid, :action, :ip_hash, :user_agent, :meta, :created_at)',
        );
        $stmt->execute([
          'loginid' => $payload['loginid'],
          'action' => $payload['action'],
          'ip_hash' => $payload['ip_hash'],
          'user_agent' => $payload['user_agent'],
          'meta' =>
            $payload['meta'] === null
              ? null
              : json_encode($payload['meta'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
          'created_at' => $payload['created_at'],
        ]);
      } catch (\Throwable $e) {
        error_log('[AuditLogger] insert failed: ' . $e->getMessage());
      }

      // (b) Einheitliche JSON-Zeile – dasselbe Payload wie die DB-Zeile.
      error_log((string) json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    } catch (\Throwable $e) {
      error_log('[AuditLogger] ' . $e->getMessage());
    }
  }

  /**
   * Bequeme Variante für Request-Handler: leitet IP und User-Agent aus dem
   * PSR-7-Request ab (REMOTE_ADDR / User-Agent-Header) und loggt sofort.
   * Ohne Request (z. B. Konsolen-Aufrufe) werden beide auf null gesetzt.
   *
   * @param array<string, mixed>|null $meta
   */
  public function logRequest(
    ?Request $request,
    ?int $loginid,
    string $action,
    ?array $meta = null,
  ): void {
    $ip = null;
    $userAgent = null;

    if ($request !== null) {
      $server = $request->getServerParams();
      $remote = $server['REMOTE_ADDR'] ?? null;
      $ip = is_string($remote) && $remote !== '' ? $remote : null;

      $header = $request->getHeaderLine('User-Agent');
      $userAgent = $header !== '' ? $header : null;
    }

    $this->log($loginid, $action, $ip, $userAgent, $meta);
  }

  /**
   * SHA-256 der IP mit optionalem Pepper (Env AUDIT_IP_PEPPER).
   * Nie Klartext-IP speichern (GDPR) – ohne Pepper ist der Hash über den
   * kleinen IPv4-Raum brute-forcebar, daher in Prod Pepper setzen.
   */
  private function hashIp(?string $ip): ?string
  {
    if ($ip === null || $ip === '') {
      return null;
    }

    $pepper = getenv('AUDIT_IP_PEPPER');

    return hash('sha256', $ip . ($pepper === false ? '' : $pepper));
  }

  /**
   * Allowlist-Filter je Action: nur dokumentierte Keys mit skalarwerten
   * Werten (string max. 500 Zeichen). Alles andere – password, email,
   * name, Tokens, Cookies, verschachtelte Arrays – wird verworfen.
   *
   * @param array<string, mixed>|null $meta
   * @return array<string, bool|float|int|string>|null null = keine Meta-Daten
   */
  private function filterMeta(string $action, ?array $meta): ?array
  {
    if ($meta === null || $meta === []) {
      return null;
    }

    $allowed = self::META_ALLOWLIST[$action] ?? [];
    $filtered = [];

    foreach ($meta as $key => $value) {
      if (!in_array($key, $allowed, true)) {
        continue; // ausserhalb der Allowlist → PII-Sperre greift
      }

      if (is_int($value) || is_float($value) || is_bool($value)) {
        $filtered[$key] = $value;
        continue;
      }

      if (is_string($value)) {
        $filtered[$key] = mb_substr($value, 0, 500);
      }
      // Arrays/Objekte werden nie übernommen (verschachtelte PII)
    }

    return $filtered === [] ? null : $filtered;
  }
}
