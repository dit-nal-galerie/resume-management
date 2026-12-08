<?php

declare(strict_types=1);

use App\Controllers\PasswordResetController;
use App\Services\PasswordResetService;
use PHPUnit\Framework\TestCase;

/**
 * S-06: PasswordResetController – Validierung und Fehlerkeys der
 * HTTP-Pfade (/request-password-reset, /validate-token, /reset-password).
 *
 * Der Konstruktor verbindet per DB::connect() (MySQL) und lädt die Config;
 * für die Tests wird er übersprungen und der reale PasswordResetService
 * mit SQLite injiziert (gleiches Prinzip wie ConsentServiceTest).
 */
class PasswordResetControllerTest extends TestCase
{
  use TestHelpers;

  private PasswordResetController $controller;
  private PDO $pdo;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

    $this->pdo->exec(
      'CREATE TABLE authentification (id INTEGER PRIMARY KEY AUTOINCREMENT, loginname TEXT, password TEXT)',
    );
    $this->pdo->exec(
      'CREATE TABLE users (
        userid INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        name TEXT,
        email TEXT
      )',
    );
    $this->pdo->exec(
      'CREATE TABLE password_reset_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        expires_at_timestamp INTEGER NOT NULL,
        is_used INTEGER DEFAULT 0
      )',
    );

    $hash = password_hash('old-secret', PASSWORD_DEFAULT);
    $this->pdo->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (1, 'john', '$hash')",
    );
    $this->pdo->exec(
      "INSERT INTO users (userid, loginid, name, email) VALUES (1, 1, 'John', 'john@example.com')",
    );

    $rc = new ReflectionClass(PasswordResetController::class);
    $this->controller = $rc->newInstanceWithoutConstructor();
    $rc
      ->getProperty('service')
      ->setValue($this->controller, new PasswordResetService($this->pdo, []));
  }

  private function insertToken(string $token, int $expiresAt, int $isUsed = 0): void
  {
    $stmt = $this->pdo->prepare(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at_timestamp, is_used)
       VALUES (1, :token, :expires, :used)',
    );
    $stmt->execute(['token' => $token, 'expires' => $expiresAt, 'used' => $isUsed]);
  }

  /* ---------------------------------------------------------------------
   * sendResetEmail (POST /request-password-reset)
   * ------------------------------------------------------------------- */

  public function testSendResetEmailRequiresFields(): void
  {
    $response = $this->controller->sendResetEmail(
      $this->makeRequest('POST', '/request-password-reset', []),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testSendResetEmailUnknownUserReturnsErrorKey(): void
  {
    // Unbekannter Nutzer: der Service antwortet vor dem Mailversand –
    // damit wird der Controller-Pfad ohne echten SMTP-Aufruf geprüft.
    $response = $this->controller->sendResetEmail(
      $this->makeRequest('POST', '/request-password-reset', [
        'email' => 'nobody@example.com',
        'loginname' => 'unknown',
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertFalse($body['success']);
    $this->assertSame('backend.error.notFound.userNotFound', $body['error']);
  }

  /* ---------------------------------------------------------------------
   * checkPasswordResetToken (GET /validate-token)
   * ------------------------------------------------------------------- */

  public function testValidateTokenRequiresToken(): void
  {
    $response = $this->controller->checkPasswordResetToken(
      $this->makeRequest('GET', '/validate-token'),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame('backend.error.validation.missingToken', $this->jsonBody($response)['error']);
  }

  public function testValidateTokenRejectsUnknownToken(): void
  {
    $response = $this->controller->checkPasswordResetToken(
      $this->makeRequest('GET', '/validate-token', [], ['token' => 'nope']),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame('backend.error.validation.invalidToken', $this->jsonBody($response)['error']);
  }

  public function testValidateTokenAcceptsValidToken(): void
  {
    $this->insertToken('valid-token', time() + 3600);

    $response = $this->controller->checkPasswordResetToken(
      $this->makeRequest('GET', '/validate-token', [], ['token' => 'valid-token']),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertSame('backend.success.passwordReset.validToken', $body['message']);
  }

  /* ---------------------------------------------------------------------
   * resetPassword (POST /reset-password, /password-reset/{token})
   * ------------------------------------------------------------------- */

  public function testResetPasswordRequiresTokenAndPassword(): void
  {
    $response = $this->controller->resetPassword(
      $this->makeRequest('POST', '/reset-password', []),
      $this->makeResponse(),
      [],
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingTokenOrPassword',
      $this->jsonBody($response)['error'],
    );
  }

  public function testResetPasswordRejectsUnknownTokenFromBody(): void
  {
    $response = $this->controller->resetPassword(
      $this->makeRequest('POST', '/reset-password', ['token' => 'nope', 'password' => 'new-pw']),
      $this->makeResponse(),
      [],
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertFalse($body['success']);
    $this->assertSame('backend.error.token.invalid', $body['error']);
  }

  public function testResetPasswordSucceedsViaUrlToken(): void
  {
    $this->insertToken('reset-token', time() + 3600);

    $response = $this->controller->resetPassword(
      $this->makeRequest('POST', '/password-reset/reset-token', ['password' => 'new-pw']),
      $this->makeResponse(),
      ['token' => 'reset-token'],
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertTrue($this->jsonBody($response)['success']);

    $hash = $this->pdo
      ->query("SELECT password FROM authentification WHERE loginname = 'john'")
      ->fetchColumn();
    $this->assertTrue(password_verify('new-pw', $hash));

    // Token single-use: zweite Validierung schlägt fehl.
    $recheck = $this->controller->checkPasswordResetToken(
      $this->makeRequest('GET', '/validate-token', [], ['token' => 'reset-token']),
      $this->makeResponse(),
    );
    $this->assertSame(400, $recheck->getStatusCode());
    $this->assertSame('backend.error.validation.invalidToken', $this->jsonBody($recheck)['error']);
  }
}
