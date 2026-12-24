<?php
use PHPUnit\Framework\TestCase;
use App\Services\ContactService;

class ContactServiceTest extends TestCase
{
  use TestHelpers;

  private ContactService $service;
  private PDO $db;

  protected function setUp(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $this->db = $pdo;
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // resolveUserIds() braucht die users-Tabelle
    $pdo->exec(
      'CREATE TABLE users (userid INTEGER PRIMARY KEY AUTOINCREMENT, loginid INTEGER, name TEXT)',
    );
    $pdo->exec("INSERT INTO users (userid, loginid, name) VALUES (1, 1, 'John Doe')");
    $pdo->exec('CREATE TABLE companies (companyId INTEGER PRIMARY KEY, ref INTEGER)');
    $pdo->exec('INSERT INTO companies (companyId, ref) VALUES (5, 1), (6, 2), (7, 10)');

    $pdo->exec(
      'CREATE TABLE contacts (
        contactid INTEGER PRIMARY KEY AUTOINCREMENT,
        vorname TEXT,
        name TEXT NOT NULL,
        email TEXT,
        anrede INTEGER,
        title TEXT,
        zusatzname TEXT,
        phone TEXT,
        mobile TEXT,
        company INTEGER,
        ref INTEGER
      )',
    );

    $this->service = new ContactService($pdo);
  }

  public function testGetContactsRequiresAuth(): void
  {
    $request = $this->makeRequest('GET', '/contacts');
    $response = $this->service->getContacts($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testCreateContactRequiresFields(): void
  {
    $request = $this->makeAuthRequest('POST', '/addContact', ['vorname' => 'Max']);
    $response = $this->service->createOrUpdateContact($request, $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testCreateContact(): void
  {
    $request = $this->makeAuthRequest('POST', '/addContact', [
      'vorname' => 'Max',
      'name' => 'Mustermann',
      'email' => 'max@example.com',
      'anrede' => 1,
      'company' => 5,
    ]);
    $response = $this->service->createOrUpdateContact($request, $this->makeResponse());

    $this->assertSame(201, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertGreaterThan(0, $body['contactid']);

    $getResponse = $this->service->getContacts(
      $this->makeAuthRequest('GET', '/contacts', [], ['companyId' => 5]),
      $this->makeResponse(),
    );
    $rows = $this->jsonBody($getResponse);

    $this->assertCount(1, $rows);
    $this->assertSame('Mustermann', $rows[0]['name']);
    $this->assertSame(1, (int) $rows[0]['ref']);
  }

  public function testUpdateContact(): void
  {
    $create = $this->service->createOrUpdateContact(
      $this->makeAuthRequest('POST', '/addContact', [
        'vorname' => 'Max',
        'name' => 'Mustermann',
        'email' => 'max@example.com',
        'anrede' => 1,
        'company' => 5,
      ]),
      $this->makeResponse(),
    );
    $contactid = $this->jsonBody($create)['contactid'];

    $update = $this->service->createOrUpdateContact(
      $this->makeAuthRequest('POST', '/addContact', [
        'contactid' => $contactid,
        'vorname' => 'Max',
        'name' => 'Musterfrau',
        'email' => 'max@example.com',
        'anrede' => 1,
        'company' => 5,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(200, $update->getStatusCode());
    $body = $this->jsonBody($update);
    $this->assertTrue($body['success']);
    $this->assertSame($contactid, $body['contactid']);

    $getResponse = $this->service->getContacts(
      $this->makeAuthRequest('GET', '/contacts', [], ['companyId' => 5]),
      $this->makeResponse(),
    );
    $rows = $this->jsonBody($getResponse);

    $this->assertCount(1, $rows);
    $this->assertSame('Musterfrau', $rows[0]['name']);
  }

  public function testLoginIdCollisionDoesNotExposeAnotherUsersContacts(): void
  {
    $this->db->exec("INSERT INTO users (userid, loginid, name) VALUES (2, 10, 'Other')");
    $this->db->exec("INSERT INTO users (userid, loginid, name) VALUES (3, 2, 'Owner')");
    $this->db->exec(
      "INSERT INTO contacts (name, ref) VALUES ('Other contact', 10), ('Own contact', 2)",
    );

    $response = $this->service->getContacts(
      $this->makeRequest('GET', '/contacts', [], [], $this->makeToken(['loginid' => 2])),
      $this->makeResponse(),
    );

    $rows = $this->jsonBody($response);
    $this->assertCount(1, $rows);
    $this->assertSame('Own contact', $rows[0]['name']);

    $create = $this->service->createOrUpdateContact(
      $this->makeRequest(
        'POST',
        '/contact',
        [
          'vorname' => 'Max',
          'name' => 'New contact',
          'email' => 'max@example.com',
          'anrede' => 1,
          'company' => 6,
          'ref' => 10,
        ],
        [],
        $this->makeToken(['loginid' => 2]),
      ),
      $this->makeResponse(),
    );
    $this->assertSame(201, $create->getStatusCode());
    $id = (int) $this->jsonBody($create)['contactid'];
    $this->assertSame(
      2,
      (int) $this->db->query("SELECT ref FROM contacts WHERE contactid=$id")->fetchColumn(),
    );
  }

  public function testUnknownLoginIdCannotMatchAUserId(): void
  {
    $this->db->exec("INSERT INTO users (userid, loginid, name) VALUES (7, 10, 'Other')");
    $token = $this->makeToken(['loginid' => 7]);
    $this->assertSame(
      401,
      $this->service
        ->getContacts($this->makeRequest('GET', '/contacts', [], [], $token), $this->makeResponse())
        ->getStatusCode(),
    );
    $this->assertSame(
      401,
      $this->service
        ->createOrUpdateContact(
          $this->makeRequest('POST', '/contact', [], [], $token),
          $this->makeResponse(),
        )
        ->getStatusCode(),
    );
  }

  public function testUpdatesCannotTakeOverAnotherUsersContact(): void
  {
    $this->db->exec("INSERT INTO contacts (contactid, name, ref) VALUES (42, 'Other', 2)");
    $body = [
      'contactid' => 42,
      'vorname' => 'Max',
      'name' => 'Changed',
      'email' => 'max@example.com',
      'anrede' => 1,
      'company' => 5,
    ];
    $response = $this->service->createOrUpdateContact(
      $this->makeAuthRequest('POST', '/contact', $body),
      $this->makeResponse(),
    );
    $this->assertSame(404, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
    $row = $this->db
      ->query('SELECT name, ref FROM contacts WHERE contactid=42')
      ->fetch(PDO::FETCH_ASSOC);
    $this->assertSame('Other', $row['name']);
    $this->assertSame(2, (int) $row['ref']);

    $body['contactid'] = 999;
    $missing = $this->service->createOrUpdateContact(
      $this->makeAuthRequest('POST', '/contact', $body),
      $this->makeResponse(),
    );
    $this->assertSame(404, $missing->getStatusCode());
    $this->assertSame($this->jsonBody($response), $this->jsonBody($missing));
  }

  public function testCreateAndUpdateRejectForeignOrMissingCompany(): void
  {
    $this->db->exec(
      "INSERT INTO contacts (contactid, name, company, ref) VALUES (42, 'Original', 5, 1)",
    );
    $body = [
      'vorname' => 'Max',
      'name' => 'Changed',
      'email' => 'max@example.com',
      'anrede' => 1,
      'company' => 6,
    ];

    foreach ([6, 999] as $company) {
      $body['company'] = $company;
      foreach ([0, 42] as $contactid) {
        $body['contactid'] = $contactid;
        $response = $this->service->createOrUpdateContact(
          $this->makeAuthRequest('POST', '/contact', $body),
          $this->makeResponse(),
        );
        $this->assertSame(404, $response->getStatusCode());
        $this->assertFalse($this->jsonBody($response)['success']);
      }
    }

    $rows = $this->db->query('SELECT name, company, ref FROM contacts')->fetchAll(PDO::FETCH_ASSOC);
    $this->assertCount(1, $rows);
    $this->assertSame('Original', $rows[0]['name']);
    $this->assertSame(5, (int) $rows[0]['company']);
    $this->assertSame(1, (int) $rows[0]['ref']);
  }
}
