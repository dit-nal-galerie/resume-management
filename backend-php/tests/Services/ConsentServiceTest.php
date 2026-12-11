<?php
use PHPUnit\Framework\TestCase;
use App\Services\ConsentService;

/**
 * S-03: serverseitige Cookie-Einwilligung (user_consent).
 * Schema kommt aus dem gemeinsamen tests/schema.sql (SQLite).
 */
class ConsentServiceTest extends TestCase
{
  use TestHelpers;

  private ConsentService $service;
  private PDO $pdo;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $ddl = file_get_contents(__DIR__ . '/../schema.sql');
    $this->pdo->exec($ddl);

    $this->service = new ConsentService($this->pdo);
  }

  private function rowCount(): int
  {
    return (int) $this->pdo->query('SELECT COUNT(*) FROM user_consent')->fetchColumn();
  }

  public function testGetRequiresAuth(): void
  {
    $response = $this->service->getConsent($this->makeRequest(), $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testSaveRequiresAuth(): void
  {
    $response = $this->service->saveConsent(
      $this->makeRequest('POST', '/me/consent', ['analytics' => true]),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(0, $this->rowCount());
  }

  public function testWithdrawRequiresAuth(): void
  {
    $response = $this->service->withdrawConsent(
      $this->makeRequest('POST', '/me/consent/withdraw'),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(0, $this->rowCount());
  }

  public function testGetReturnsNullWithoutStoredDecision(): void
  {
    $response = $this->service->getConsent(
      $this->makeAuthRequest('GET', '/me/consent'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);

    $this->assertTrue($body['success']);
    $this->assertNull($body['consent']);
  }

  public function testSaveStoresDecisionAndReadsItBack(): void
  {
    $save = $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => true, 'version' => 1]),
      $this->makeResponse(),
    );

    $this->assertSame(200, $save->getStatusCode());
    $saved = $this->jsonBody($save)['consent'];

    $this->assertTrue($saved['necessary']);
    $this->assertTrue($saved['analytics']);
    $this->assertNotNull($saved['decidedAt']);
    $this->assertNull($saved['withdrawnAt']);
    $this->assertSame(1, $saved['version']);

    $get = $this->service->getConsent(
      $this->makeAuthRequest('GET', '/me/consent'),
      $this->makeResponse(),
    );
    $fetched = $this->jsonBody($get)['consent'];

    $this->assertTrue($fetched['analytics']);
    $this->assertSame($this->rowCount(), 1);
  }

  public function testSaveRejectsNonBooleanAnalytics(): void
  {
    $response = $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => 'yes']),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
    $this->assertSame(0, $this->rowCount());
  }

  public function testSaveRejectsMissingAnalytics(): void
  {
    $response = $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['version' => 1]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(0, $this->rowCount());
  }

  public function testSaveIsRepeatableAndKeepsOneRow(): void
  {
    $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => true]),
      $this->makeResponse(),
    );
    $second = $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => false, 'version' => 1]),
      $this->makeResponse(),
    );

    $consent = $this->jsonBody($second)['consent'];

    $this->assertFalse($consent['analytics']);
    $this->assertNull($consent['withdrawnAt']);
    $this->assertSame(1, $this->rowCount());
  }

  public function testWithdrawKeepsHistoryAndDisablesAnalytics(): void
  {
    $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => true]),
      $this->makeResponse(),
    );

    $withdraw = $this->service->withdrawConsent(
      $this->makeAuthRequest('POST', '/me/consent/withdraw'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $withdraw->getStatusCode());
    $consent = $this->jsonBody($withdraw)['consent'];

    $this->assertFalse($consent['analytics']);
    $this->assertNotNull($consent['withdrawnAt']);
    // Historie bleibt erhalten
    $this->assertSame(1, $this->rowCount());
  }

  public function testWithdrawWithoutStoredDecisionCreatesHistoryRow(): void
  {
    $response = $this->service->withdrawConsent(
      $this->makeAuthRequest('POST', '/me/consent/withdraw'),
      $this->makeResponse(),
    );

    $consent = $this->jsonBody($response)['consent'];

    $this->assertSame(200, $response->getStatusCode());
    $this->assertFalse($consent['analytics']);
    $this->assertNotNull($consent['withdrawnAt']);
    $this->assertSame(1, $this->rowCount());
  }

  public function testUsersOnlySeeTheirOwnConsent(): void
  {
    // Nutzer 1 speichert
    $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => true]),
      $this->makeResponse(),
    );

    // Nutzer 2 sieht nichts davon
    $other = $this->service->getConsent(
      $this->makeRequest('GET', '/me/consent', [], [], $this->makeToken(['loginid' => 2])),
      $this->makeResponse(),
    );

    $this->assertSame(200, $other->getStatusCode());
    $this->assertNull($this->jsonBody($other)['consent']);

    // Und kann nichts darüber schreiben/löschen – eigene Zeile von Nutzer 1 bleibt
    $this->service->withdrawConsent(
      $this->makeRequest(
        'POST',
        '/me/consent/withdraw',
        [],
        [],
        $this->makeToken(['loginid' => 2]),
      ),
      $this->makeResponse(),
    );

    $own = $this->service->getConsent(
      $this->makeAuthRequest('GET', '/me/consent'),
      $this->makeResponse(),
    );

    $this->assertTrue($this->jsonBody($own)['consent']['analytics']);
    $this->assertSame(2, $this->rowCount());
  }

  /* ---------------------------------------------------------------------
   * S-08: Audit-Log (consent_grant / consent_withdraw)
   * ------------------------------------------------------------------- */

  public function testSaveAndWithdrawWriteAuditLogRows(): void
  {
    $save = $this->service->saveConsent(
      $this->makeAuthRequest('POST', '/me/consent', ['analytics' => true, 'version' => 1]),
      $this->makeResponse(),
    );
    $withdraw = $this->service->withdrawConsent(
      $this->makeAuthRequest('POST', '/me/consent/withdraw'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $save->getStatusCode());
    $this->assertSame(200, $withdraw->getStatusCode());

    $rows = $this->pdo->query('SELECT * FROM audit_log ORDER BY id')->fetchAll();
    $this->assertCount(2, $rows);

    $this->assertSame('consent_grant', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);
    $grantMeta = json_decode((string) $rows[0]['meta'], true);
    $this->assertTrue($grantMeta['analytics']);
    $this->assertSame(1, $grantMeta['version']);

    $this->assertSame('consent_withdraw', $rows[1]['action']);
    $this->assertSame(1, (int) $rows[1]['loginid']);
    $withdrawMeta = json_decode((string) $rows[1]['meta'], true);
    $this->assertFalse($withdrawMeta['analytics']);

    // Kein PII in den Meta-Daten.
    $everything = (string) $rows[0]['meta'] . (string) $rows[1]['meta'];
    $this->assertStringNotContainsString('john', $everything);
    $this->assertStringNotContainsString('@', $everything);
  }
}
