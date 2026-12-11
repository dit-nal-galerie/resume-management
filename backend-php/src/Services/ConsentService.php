<?php
namespace App\Services;

use PDO;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\ResponseInterface as Response;

/**
 * Serverseitige Cookie-Einwilligung (S-03, ADR-10).
 *
 * Eine Zeile je Nutzer in user_consent. Der Widerruf wird historisiert
 * (withdrawn_at) und analytics wird auf 0 gesetzt – die Zeile bleibt stehen.
 */
class ConsentService
{
  private AuditLogger $audit;

  public function __construct(private PDO $db, ?AuditLogger $audit = null)
  {
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->audit = $audit ?? new AuditLogger($db);
  }

  /** loginid aus JWT; null = nicht eingeloggt. */
  private function loginId(Request $request): ?int
  {
    $loginid = AuthService::getUserIdFromToken($request);

    return $loginid === null ? null : (int) $loginid;
  }

  private function unauthorized(Response $response): Response
  {
    $response
      ->getBody()
      ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));

    return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
  }

  private function invalidBody(Response $response): Response
  {
    $response
      ->getBody()
      ->write(
        json_encode(['success' => false, 'error' => 'backend.error.validation.invalidConsent']),
      );

    return $response->withStatus(400)->withHeader('Content-Type', 'application/json');
  }

  private function respond(Response $response, int $status, ?array $consent): Response
  {
    $response->getBody()->write(json_encode(['success' => true, 'consent' => $consent]));

    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }

  /** Liest die Zeile des Nutzers (null = noch keine Entscheidung gespeichert). */
  private function fetch(int $loginid): ?array
  {
    $st = $this->db->prepare(
      'SELECT necessary, analytics, decided_at, withdrawn_at, version
       FROM user_consent WHERE loginid = :loginid',
    );
    $st->execute(['loginid' => $loginid]);
    $row = $st->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
      return null;
    }

    return [
      'necessary' => (bool) $row['necessary'],
      'analytics' => (bool) $row['analytics'],
      'decidedAt' => $row['decided_at'],
      'withdrawnAt' => $row['withdrawn_at'],
      'version' => (int) $row['version'],
    ];
  }

  /**
   * GET /me/consent
   * 401 ohne Token, sonst {success:true, consent: {...}|null}.
   */
  public function getConsent(Request $request, Response $response): Response
  {
    $loginid = $this->loginId($request);

    if ($loginid === null) {
      return $this->unauthorized($response);
    }

    return $this->respond($response, 200, $this->fetch($loginid));
  }

  /**
   * POST /me/consent  Body: {analytics: bool, version?: int}
   * Speichert die Entscheidung (necessary immer true, Widerruf wird aufgehoben).
   */
  public function saveConsent(Request $request, Response $response): Response
  {
    $loginid = $this->loginId($request);

    if ($loginid === null) {
      return $this->unauthorized($response);
    }

    $data = (array) $request->getParsedBody();

    if (!ValidationService::requireFields($data, ['analytics']) || !is_bool($data['analytics'])) {
      return $this->invalidBody($response);
    }

    $version = $data['version'] ?? 1;

    if (!ValidationService::isPositiveInt($version)) {
      return $this->invalidBody($response);
    }

    $analytics = $data['analytics'] ? 1 : 0;

    // Portabler Upsert (kein ON DUPLICATE KEY – SQLite in den Tests)
    $exists = $this->db->prepare('SELECT loginid FROM user_consent WHERE loginid = :loginid');
    $exists->execute(['loginid' => $loginid]);

    if ($exists->fetch(PDO::FETCH_ASSOC)) {
      $update = $this->db->prepare(
        'UPDATE user_consent
         SET necessary = 1, analytics = :analytics, decided_at = CURRENT_TIMESTAMP,
             withdrawn_at = NULL, version = :version
         WHERE loginid = :loginid',
      );
      $update->execute([
        'analytics' => $analytics,
        'version' => $version,
        'loginid' => $loginid,
      ]);
    } else {
      $insert = $this->db->prepare(
        'INSERT INTO user_consent (loginid, necessary, analytics, decided_at, version)
         VALUES (:loginid, 1, :analytics, CURRENT_TIMESTAMP, :version)',
      );
      $insert->execute([
        'loginid' => $loginid,
        'analytics' => $analytics,
        'version' => $version,
      ]);
    }

    // S-08: Einwilligung protokollieren (nur allowlist-Keys, kein PII).
    $this->audit->logRequest($request, $loginid, 'consent_grant', [
      'analytics' => (bool) $analytics,
      'version' => (int) $version,
    ]);

    return $this->respond($response, 200, $this->fetch($loginid));
  }

  /**
   * POST /me/consent/withdraw
   * Widerruf historisiert: analytics = 0, withdrawn_at = jetzt, Zeile bleibt.
   */
  public function withdrawConsent(Request $request, Response $response): Response
  {
    $loginid = $this->loginId($request);

    if ($loginid === null) {
      return $this->unauthorized($response);
    }

    $exists = $this->db->prepare('SELECT loginid FROM user_consent WHERE loginid = :loginid');
    $exists->execute(['loginid' => $loginid]);

    if ($exists->fetch(PDO::FETCH_ASSOC)) {
      $update = $this->db->prepare(
        'UPDATE user_consent
         SET analytics = 0, withdrawn_at = CURRENT_TIMESTAMP
         WHERE loginid = :loginid',
      );
      $update->execute(['loginid' => $loginid]);
    } else {
      // Noch keine Zeile: Widerruf wird trotzdem historisiert.
      $insert = $this->db->prepare(
        'INSERT INTO user_consent (loginid, necessary, analytics, withdrawn_at, version)
         VALUES (:loginid, 1, 0, CURRENT_TIMESTAMP, 1)',
      );
      $insert->execute(['loginid' => $loginid]);
    }

    // S-08: Widerruf protokollieren (nur allowlist-Keys, kein PII).
    $this->audit->logRequest($request, $loginid, 'consent_withdraw', ['analytics' => false]);

    return $this->respond($response, 200, $this->fetch($loginid));
  }
}
