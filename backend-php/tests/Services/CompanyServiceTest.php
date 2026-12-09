<?php
use PHPUnit\Framework\TestCase;
use App\Services\CompanyService;

class CompanyServiceTest extends TestCase
{
  use TestHelpers;

  private CompanyService $service;
  private PDO $pdo;

  protected function setUp(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec(
      'CREATE TABLE companies (
        companyId INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        city TEXT,
        street TEXT,
        houseNumber TEXT,
        postalCode TEXT,
        isrecruter INTEGER DEFAULT 0,
        ref INTEGER
      )',
    );
    $this->service = new CompanyService($pdo);
    $this->pdo = $pdo;
  }

  public function testAddCompanyRequiresAuth(): void
  {
    $request = $this->makeRequest('POST', '/addCompany', ['name' => 'Acme']);
    $response = $this->service->addCompany($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testAddCompanyRequiresName(): void
  {
    $request = $this->makeAuthRequest('POST', '/addCompany', []);
    $response = $this->service->addCompany($request, $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testAddAndGetCompanies(): void
  {
    $request = $this->makeAuthRequest('POST', '/addCompany', [
      'name' => 'Acme',
      'city' => 'Berlin',
      'street' => 'Hauptstrasse',
      'houseNumber' => '1',
      'postalCode' => '10115',
      'isRecruter' => true,
    ]);
    $response = $this->service->addCompany($request, $this->makeResponse());

    $this->assertSame(201, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertGreaterThan(0, $body['companyId']);

    $getResponse = $this->service->getCompanies(
      $this->makeAuthRequest('GET', '/companies'),
      $this->makeResponse(),
    );
    $this->assertSame(200, $getResponse->getStatusCode());
    $rows = $this->jsonBody($getResponse);

    $this->assertCount(1, $rows);
    $this->assertSame('Acme', $rows[0]['name']);
    $this->assertSame(1, (int) $rows[0]['ref']);
    $this->assertSame(1, (int) $rows[0]['isRecruter']);
  }

  /**
   * H-25 (php:S2761): isRecruter wird per (int)(bool) nach DB geschrieben -
   * die Kanten des Bool-Casts duerfen sich durch die Refactorung nicht aendern.
   */
  public function testAddCompanyCastsIsRecruterToBool(): void
  {
    $cases = [[true, 1], ['1', 1], ['recruiting', 1], [false, 0], [0, 0], ['0', 0], ['', 0]];

    foreach ($cases as $index => [$input, $expected]) {
      $request = $this->makeAuthRequest('POST', '/addCompany', [
        'name' => "Firma {$index}",
        'isRecruter' => $input,
      ]);
      $response = $this->service->addCompany($request, $this->makeResponse());

      $this->assertSame(201, $response->getStatusCode(), "Case {$index}");
    }

    // Ohne isRecruter-Feld bleibt der DB-Default 0
    $response = $this->service->addCompany(
      $this->makeAuthRequest('POST', '/addCompany', ['name' => 'Ohne Feld']),
      $this->makeResponse(),
    );
    $this->assertSame(201, $response->getStatusCode());

    $rows = $this->pdo
      ->query('SELECT name, isrecruter FROM companies ORDER BY companyId')
      ->fetchAll(PDO::FETCH_ASSOC);

    $this->assertCount(count($cases) + 1, $rows);
    foreach ($cases as $index => [$input, $expected]) {
      $this->assertSame($expected, (int) $rows[$index]['isrecruter'], "Case {$index}");
    }
    $this->assertSame(0, (int) $rows[count($cases)]['isrecruter']);
  }
}
